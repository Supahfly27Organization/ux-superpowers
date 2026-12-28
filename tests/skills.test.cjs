'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const plugin = require('../.claude-plugin/plugin.json');

const REPO = path.join(__dirname, '..');
const UX = path.join(REPO, 'scripts', 'ux.cjs');
const EXPECTED_SKILLS = 1;
const MAX_DESCRIPTION = 200;
const MAX_WORDS = 900;

/** Paths are relative to the repository, with forward slashes. */
const filesBelow = (folder) => fs.readdirSync(path.join(REPO, folder), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(REPO, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
/** A checkout on Windows may have CRLF line endings. */
const read = (file) => fs.readFileSync(path.join(REPO, file), 'utf8').replaceAll('\r\n', '\n');

const markdown = filesBelow('skills').filter((file) => file.endsWith('.md'));
const skills = markdown.filter((file) => path.posix.basename(file) === 'SKILL.md');

/** The one-line fields between the two --- lines at the top. */
function frontmatter(file) {
  const [, block] = /^---\n(.*?)\n---\n/s.exec(read(file)) ?? assert.fail(`${file} has no frontmatter`);
  return Object.fromEntries(block.split('\n').map((line) => {
    // YAML reads a second ": " as another field, unless the value is in quotes.
    const [, name, quoted, plain] = /^([\w-]+): (?:"([^"\\]+)"|(?!["'])((?:(?!: | #).)+))$/.exec(line)
      ?? assert.fail(`${file}: cannot read "${line}"`);
    return [name, quoted ?? plain];
  }));
}

/** Every code span, and every line of a code block. */
function codeIn(file) {
  const fence = /^ *```[^\n]*\n(.*?)^ *```$/gms;
  const text = read(file);
  const blockLines = [...text.matchAll(fence)].flatMap(([, body]) => body.replace(/\\\n\s*/g, ' ').split('\n'));
  const spans = [...text.replace(fence, '').matchAll(/`([^`]+)`/g)].map(([, span]) => span.replace(/\s+/g, ' '));
  return [...blockLines, ...spans];
}

/** Every use of the `ux` command, as lists of arguments. */
function uxCalls(file) {
  const calls = codeIn(file).map((code) => /^\s*ux (.+)$/.exec(code)?.[1]).filter(Boolean);
  // Quotes keep an argument together, and so do the angle brackets of a placeholder.
  return calls.map((call) => call.match(/(?:"[^"]*"|<[^>]*>|[^\s"<])+/g).map((arg) => arg.replaceAll('"', '')));
}

describe('skills', () => {
  it(`there are ${EXPECTED_SKILLS}, each directly in a folder that plugin.json lists`, () => {
    assert.equal(skills.length, EXPECTED_SKILLS);
    const listed = plugin.skills.map((folder) => path.posix.normalize(`${folder}/`));
    for (const folder of listed) assert.ok(fs.statSync(path.join(REPO, folder)).isDirectory(), folder);
    for (const file of skills) assert.ok(listed.includes(`${path.posix.dirname(path.posix.dirname(file))}/`), file);
  });

  it('every skill has a name, a short description and a short text', () => {
    assert.notEqual(skills.length, 0);
    for (const file of skills) {
      const { name, description } = frontmatter(file);
      assert.equal(name, path.posix.basename(path.posix.dirname(file)));
      assert.ok(description, `${file} has no description`);
      assert.ok(description.length <= MAX_DESCRIPTION, `${file}: the description has ${description.length} characters`);
      const words = read(file).split(/\s+/).filter(Boolean).length;
      assert.ok(words < MAX_WORDS, `${file} has ${words} words`);
    }
  });

  it('every relative link leads to a file', () => {
    assert.notEqual(markdown.length, 0);
    for (const file of markdown) {
      for (const [, target] of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^([a-z]+:|#)/i.test(target)) continue;
        const linked = path.join(REPO, path.dirname(file), target.replace(/#.*$/, ''));
        assert.ok(fs.existsSync(linked), `${file} links to ${target}`);
      }
    }
  });

  it('every ux command and option in the texts exists', (t) => {
    // Without a project a correct command stops at "no project", and a wrong one before that.
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'ux skills '));
    t.after(() => fs.rmSync(empty, { recursive: true, force: true }));
    const calls = new Map(markdown.flatMap((file) => uxCalls(file).map((args) => [args.join(' '), { file, args }])));
    assert.notEqual(calls.size, 0);
    for (const [call, { file, args }] of calls) {
      if (args[0] === '<args>') continue; // The sentence that says how to run ux.
      const { stdout, stderr } = spawnSync(process.execPath, [UX, ...args], { cwd: empty, encoding: 'utf8' });
      fs.rmSync(path.join(empty, 'docs'), { recursive: true, force: true }); // What `ux init` made.
      const where = `"ux ${call}" in ${file}: ${stderr}`;
      // The name alone, as in "`ux request` prints a code", only has to exist.
      if (args.length === 1) assert.doesNotMatch(stderr, /There is no command/, where);
      else assert.match(stdout + stderr, /There is no UX Superpowers project/, where);
    }

    // Options that are explained by themselves, as in "`--by` is a role".
    const help = spawnSync(process.execPath, [UX, 'help'], { encoding: 'utf8' }).stdout;
    const known = new Set(help.match(/--[a-z][\w-]*/g));
    for (const file of markdown) {
      const named = codeIn(file).flatMap((code) => /^\s*(--[a-z][\w-]*)/.exec(code)?.[1] ?? []);
      for (const option of named) assert.ok(known.has(option), `${option} in ${file}`);
    }
  });
});
