'use strict';

// THIRD_PARTY_NOTICES.md against the files that it is about. An entry is a "### " heading under "## Adapted material", a
// table with the fields below, and the notice of the source in a block of code. Most files adapt nothing. One that does says so
// with "adapted from <address>", as docs/skill-standard.md asks. SIGNS also knows other usual wordings and lines of licenses.
// A passage that nobody marks is not found here.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

const FIELDS = ['Repository', 'Commit', 'Original path', 'Our file', 'Changes', 'License'];
const inOneLine = (text) => text.replace(/[“”']/g, '"').replace(/\s+/g, ' ');
/** The text of the MIT license without its line of copyright. Ours has the same. */
const MIT = read('LICENSE').slice(read('LICENSE').indexOf('Permission is hereby granted')).trim();
/** What has to stand in the notice of a source, by its license: the whole text, or its first and last parts. */
const NOTICES = {
  'Apache-2.0': ['Apache License Version 2.0, January 2004', 'Grant of Patent License', 'END OF TERMS AND CONDITIONS'],
  'BSD-3-Clause': [
    'Copyright', 'Redistribution and use in source and binary forms', 'Redistributions in binary form must reproduce', 'Neither the name of',
    'THIS SOFTWARE IS PROVIDED BY',
  ],
  'CC0-1.0': ['public domain'],
  MIT: ['Copyright', MIT],
};
/** The repositories that the matrix pins, as [owner/name, commit]. */
const PINNED = new Map([...read('docs/skill-selection-matrix.md').matchAll(/^\| ([\w.-]+\/[\w.-]+)[^|]*\| `([0-9a-f]{40})`/gm)]
  .map(([, name, commit]) => [name.toLowerCase(), commit]));

// ---- The files that are looked at

/** Files and folders that are left out, and why. All others of the repository are looked at, also new ones. */
const LEFT_OUT = {
  LICENSE: 'our own license',
  'THIRD_PARTY_NOTICES.md': 'the notices',
  'docs/research': 'quotes and names other projects; the notices have a section for these notes',
  'docs/superpowers': 'plans, which name the sources to read',
  'docs/upstream-research.md': 'as docs/research',
  'docs/skill-selection-matrix.md': 'as docs/research',
  spec: 'names the sources to look at',
  'tests/lint-tokens.test.cjs': 'has a line of a license as input',
  'tests/notices.test.cjs': 'has the signs as input',
};

/** The files of the repository, with new ones that are not committed yet, but without what Git ignores. */
function lookedAt() {
  const list = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
  return [...new Set(list.split('\0'))].filter((file) => file && fs.existsSync(path.join(ROOT, file))
    && !Object.keys(LEFT_OUT).some((name) => file === name || file.startsWith(`${name}/`)));
}

// ---- What a file says about itself

const names = `(?<![\\w.-])(?:${[...PINNED.keys()].map((name) => name.replaceAll('.', '\\.')).join('|')})(?![\\w-])`;
const place = `(?:https?://|${names})`;
const SIGNS = [
  new RegExp(`\\b(?:adapted|borrowed|copied|derived|modified|ported|taken|translated)\\b[^.]{0,40}?\\sfrom\\s[^.]{0,30}?${place}`, 'i'),
  new RegExp(`\\bbased\\s+on\\s[^.]{0,30}?${place}`, 'i'),
  /\bsource:\s+\W?https?:\/\/(?:gist\.)?git(?:hub|lab)\.com\//i,
  // "Adapted from Intent": the name of a project.
  /\b[Aa]dapted\b(?:,[^.,]{0,40},)?\s+from\s+(?:the\s+)?[A-Z]/,
  /SPDX-License-Identifier:|@license\b|\bLicensed under\b|\bAll rights reserved\b|\|\s*(?:Apache|BSD|ISC|MIT)[\w .-]*License\b/i,
  /\bCopyright\s+(?:(?:\(c\)|©)\s*[\w.]|\d{4}\b)/i,
  /\bCopyright\s+[A-Z]/,
  /\bPermission[\s*#/]+is[\s*#/]+hereby[\s*#/]+granted\b/i,
  // Code that many projects pass on, mostly without its author.
  /\bmulberry32\b|0x6d2b79f5/i,
];
const FONT = /\.(?:eot|otf|ttf|woff2?)$/i;
/** What Claude reads. The name of a source has no other business there. */
const INSTRUCTIONS = /^(?:agents|playbooks|profiles|skills)\//;
const SOURCE = new RegExp(names, 'i');

const isAdapted = (file, text) => FONT.test(file) || SIGNS.some((sign) => sign.test(text)) || (INSTRUCTIONS.test(file) && SOURCE.test(text));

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
    else for (const part of needed) if (!inOneLine(notice).includes(inOneLine(part))) say(`the notice does not hold "${part.slice(0, 60)}"`);
  }
  return found;
}

// ---- Tests

const adapted = lookedAt().filter((file) => isAdapted(file, FONT.test(file) ? '' : read(file)));

test('each adapted file has a complete entry in the notices, and each entry a file', () => {
  const exists = (file) => fs.statSync(path.join(ROOT, file), { throwIfNoEntry: false })?.isFile() === true;
  assert.deepEqual(problemsOf(read('THIRD_PARTY_NOTICES.md'), { files: adapted, exists }), []);
});

test('the check of the notices finds what is missing', () => {
  const [[repository, commit]] = PINNED;
  const mit = `Copyright (c) 2026 A\n\n${MIT}\n`;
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
  assert.equal(check(make({}, 'Copyright (c) 2026 A\n')).length, 1);
  assert.equal(check(make({}, `${MIT}\n`)).length, 1);
  assert.deepEqual(check(make({}, mit.replace(/"/g, "'").replace(/\n(?=.)/g, '\n  '))), [], 'other line breaks and quotes');
  // A stub is not the text of the license.
  const stub = 'Copyright (c) 2026 A\nPermission is hereby granted, free of charge\nTHE SOFTWARE IS PROVIDED WITHOUT WARRANTY OF ANY KIND\n';
  assert.equal(check(make({}, stub)).length, 1);
  assert.equal(check(make({ License: 'Apache-2.0' }, 'Apache License Version 2.0\n')).length, 3);
});

test('a file says that it is adapted by a source or a license, not by the word alone', () => {
  const [name] = PINNED.keys();
  for (const text of [
    'Adapted from https://example.com/a', `copied\nfrom \`${name}\``, `Ported from [${name}](x)`,
    `This text is based on https://github.com/${name}`, 'modified from https://example.com/a', `adapted from the ${name} repository`,
    `Adapted, with changes, from ${name}`, 'Adapted from Intent `strategize`', `Source: https://github.com/${name} (CC0)`,
    'Source: https://github.com/somebody/skills', 'Copyright Somebody and others',
    '// SPDX-License-Identifier: MIT', '/* Copyright (c) 2026 Somebody */', 'Copyright © Somebody',
    'Copyright 2026 The Flutter Authors. All rights reserved.', 'Copyright (c) .NET Foundation and Contributors',
    '/*! tool v4.1.0 | MIT License */', 'Licensed under the Apache License, Version 2.0', 'Permission is hereby\n * granted, free of charge, to any person',
  ]) assert.ok(isAdapted('a.md', text), text);
  for (const text of [
    'Text in quotes is copied from project files.', 'taken from the criteria', 'Adapted to the project', 'the copyright year',
    'Write `adapted from <address>` beside the passage.', 'Work based on the approved design. See https://example.com/a', 'It is under the [MIT](LICENSE).',
  ]) assert.ok(!isAdapted('a.md', text), text);
  assert.ok(isAdapted('fonts/a.woff2', ''));
  // The bare name of a source counts where Claude reads it. Elsewhere it can be a credit or a link.
  for (const folder of ['agents', 'playbooks', 'profiles', 'skills']) assert.ok(isAdapted(`${folder}/a.md`, `See https://github.com/${name}.`), folder);
  assert.ok(!isAdapted('README.md', `Compared with ${name}.`));
});

test('every file of the repository is looked at, apart from the named ones', () => {
  const files = lookedAt();
  for (const file of ['README.md', 'package.json', 'tests/helpers.cjs', '.claude-plugin/plugin.json', 'skills/ux/ux-brief/SKILL.md']) {
    assert.ok(files.includes(file), file);
  }
  for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'spec/decisions.md']) assert.ok(!files.includes(file), file);
  // An exception for a file that is gone would hide a new one of that name.
  for (const name of Object.keys(LEFT_OUT)) assert.ok(fs.existsSync(path.join(ROOT, name)), name);
});
