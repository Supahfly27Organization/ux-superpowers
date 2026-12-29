'use strict';

// THIRD_PARTY_NOTICES.md against the files that it is about. An entry is a "### " heading under "## Adapted material", a
// table with the fields below, and the notice of the source in a block of code. Most files adapt nothing: they say what
// they took over only if they did, with "adapted from <address or owner/repository>" or a line of a license.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

const FIELDS = ['Repository', 'Commit', 'Original path', 'Our file', 'Changes', 'License'];
/** What has to stand in the notice of a source, by its license. */
const NOTICES = {
  'Apache-2.0': [/Apache License/, /Version 2\.0/],
  'BSD-3-Clause': [/Copyright/, /Redistribution and use/],
  'CC0-1.0': [/public domain/],
  MIT: [/Copyright/, /Permission is hereby granted/, /WITHOUT WARRANTY OF ANY KIND/],
};
/** The repositories that the matrix pins, as [owner/name, commit]. */
const PINNED = new Map([...read('docs/skill-selection-matrix.md').matchAll(/^\| ([\w.-]+\/[\w.-]+)[^|]*\| `([0-9a-f]{40})`/gm)]
  .map(([, name, commit]) => [name.toLowerCase(), commit]));

// ---- The files that are looked at

const FOLDERS = [
  '.claude-plugin', '.github', 'agents', 'commands', 'docs', 'evals', 'examples', 'hooks', 'playbooks', 'profiles',
  'providers', 'references', 'schemas', 'scripts', 'skills',
];
/** Notes about other projects: they quote and name them. The notices have a section of their own for these. */
const NOTES = ['docs/research', 'docs/superpowers', 'docs/upstream-research.md', 'docs/skill-selection-matrix.md'];
const NOT_OURS = new Set(['node_modules', 'dist', 'test-results', 'playwright-report']);

function* filesBelow(rel) {
  for (const entry of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
    const file = `${rel}/${entry.name}`;
    if (NOTES.includes(file) || NOT_OURS.has(entry.name)) continue;
    if (entry.isDirectory()) yield* filesBelow(file);
    else if (entry.isFile()) yield file;
  }
}

// ---- What a file says about itself

const names = [...PINNED.keys()].map((name) => name.replaceAll('.', '\\.')).join('|');
const SIGNS = [
  new RegExp(`\\b(?:adapted|borrowed|copied|derived|ported|taken|translated)\\s+from\\s+[<\`[(]*(?:https?://|(?:${names})\\b)`, 'i'),
  /SPDX-License-Identifier:|@license\b|\bCopyright \(c\) \d{4}/i,
  // Code that many projects pass on, mostly without its author.
  /\bmulberry32\b|0x6d2b79f5/i,
];
const FONT = /\.(?:eot|otf|ttf|woff2?)$/i;

const isAdapted = (file, text) => FONT.test(file) || SIGNS.some((sign) => sign.test(text));

// ---- The entries

const codes = (text) => [...(text ?? '').matchAll(/`([^`]+)`/g)].map(([, value]) => value);

function entriesOf(notices) {
  const part = notices.split(/^## /m).find((text) => text.startsWith('Adapted material\n')) ?? '';
  return part.split(/^### /m).slice(1).map((text) => ({
    title: text.split('\n', 1)[0],
    fields: Object.fromEntries([...text.matchAll(/^\| ([^|]+?) \| (.*?) \|$/gm)].map(([, key, value]) => [key, value.trim()])),
    notice: /^```\w*\n([\s\S]*?)^```$/m.exec(text)?.[1] ?? '',
  }));
}

/** What is wrong with the notices, as sentences. `files` holds the adapted files, `exists` says whether a file is there. */
function problemsOf(notices, { files, exists }) {
  const entries = entriesOf(notices);
  const listed = new Set(entries.flatMap(({ fields }) => codes(fields['Our file'])));
  const found = files.filter((file) => !listed.has(file)).map((file) => `${file} holds adapted material and has no entry`);
  for (const { title, fields, notice } of entries) {
    const say = (text) => found.push(`${title}: ${text}`);
    for (const name of FIELDS) if (!fields[name]) say(`"${name}" is missing`);
    const [commit] = codes(fields.Commit);
    if (!/^[0-9a-f]{40}$/.test(commit)) say('the commit is not a full one');
    const [, repository] = /github\.com\/([\w.-]+\/[\w.-]+)/.exec(fields.Repository) ?? [];
    const pinned = PINNED.get(repository?.toLowerCase());
    if (pinned && pinned !== commit) say(`the matrix pins ${pinned}`);
    const ours = codes(fields['Our file']);
    if (!ours.length) say('"Our file" names no file');
    for (const file of ours) if (!exists(file)) say(`${file} does not exist`);
    const needed = NOTICES[/^[\w.-]+/.exec(fields.License ?? '')?.[0]];
    if (!needed) say(`the license is none of ${Object.keys(NOTICES).join(', ')}`);
    else for (const sign of needed) if (!sign.test(notice.replace(/\s+/g, ' '))) say(`the notice does not say ${sign.source}`);
  }
  return found;
}

// ---- Tests

const adapted = FOLDERS.filter((folder) => fs.existsSync(path.join(ROOT, folder))).flatMap((folder) => [...filesBelow(folder)])
  .filter((file) => isAdapted(file, FONT.test(file) ? '' : read(file)));

test('each adapted file has a complete entry in the notices, and each entry a file', () => {
  const exists = (file) => fs.statSync(path.join(ROOT, file), { throwIfNoEntry: false })?.isFile() === true;
  assert.deepEqual(problemsOf(read('THIRD_PARTY_NOTICES.md'), { files: adapted, exists }), []);
});

test('the check of the notices finds what is missing', () => {
  const [[repository, commit]] = PINNED;
  const mit = 'Copyright (c) 2026 A\nPermission is hereby granted, free of charge\nTHE SOFTWARE IS PROVIDED WITHOUT\nWARRANTY OF ANY KIND\n';
  const make = (changes = {}, notice = mit) => {
    const fields = {
      Repository: `https://github.com/${repository}`, Commit: `\`${commit}\``, 'Original path': '`a.md`', 'Our file': '`skills/a.md`',
      Changes: 'Shorter', License: 'MIT', ...changes,
    };
    const rows = Object.entries(fields).map(([key, value]) => `| ${key} | ${value} |\n`).join('');
    return `# Notices\n\n## Adapted material\n\n### A\n\n| Field | Value |\n|---|---|\n${rows}\n\`\`\`text\n${notice}\`\`\`\n\n## More\n`;
  };
  const check = (notices, files = ['skills/a.md']) => problemsOf(notices, { files, exists: (file) => file === 'skills/a.md' });

  assert.deepEqual(check(make()), []);
  assert.deepEqual(check('# Notices\n'), ['skills/a.md holds adapted material and has no entry']);
  assert.deepEqual(check(make(), ['skills/a.md', 'skills/b.md']), ['skills/b.md holds adapted material and has no entry']);
  assert.deepEqual(check(make({ 'Our file': '`skills/a.md`, `skills/gone.md`' })), ['A: skills/gone.md does not exist']);
  assert.deepEqual(check(make({ 'Our file': 'the skill' }), []), ['A: "Our file" names no file']);
  assert.deepEqual(check(make({ Changes: '' })), ['A: "Changes" is missing']);
  assert.deepEqual(check(make({ Commit: '`main`' })), ['A: the commit is not a full one', `A: the matrix pins ${commit}`]);
  assert.deepEqual(check(make({ Commit: `\`${'0'.repeat(40)}\`` })), [`A: the matrix pins ${commit}`]);
  assert.deepEqual(check(make({ License: 'Unknown' })), [`A: the license is none of ${Object.keys(NOTICES).join(', ')}`]);
  assert.deepEqual(check(make({}, 'Copyright (c) 2026 A\n')).length, 2);
});

test('a file says that it is adapted by a source or a license, not by the word alone', () => {
  const [name] = PINNED.keys();
  for (const text of [
    'Adapted from https://example.com/a', `copied\nfrom \`${name}\``, `Ported from [${name}](x)`,
    '// SPDX-License-Identifier: MIT', '/* Copyright (c) 2026 Somebody */',
  ]) assert.ok(isAdapted('a.md', text), text);
  for (const text of ['Text in quotes is copied from project files.', 'taken from the criteria', 'Adapted to the project', 'the copyright year']) {
    assert.ok(!isAdapted('a.md', text), text);
  }
  assert.ok(isAdapted('fonts/a.woff2', ''));
});
