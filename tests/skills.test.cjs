'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CHECKPOINTS, EVIDENCE_COVERS } = require('../scripts/lib/gates.cjs');
const { validate } = require('../scripts/lib/schema.cjs');
const plugin = require('../.claude-plugin/plugin.json');
const SCHEMAS = ['config', 'feature', 'nodes'].map((name) => require(`../schemas/${name}.schema.json`));
const evidenceSchema = require('../schemas/evidence.schema.json');
const featureSchema = require('../schemas/feature.schema.json');
const findingSchema = require('../schemas/finding.schema.json');
const nodesSchema = require('../schemas/nodes.schema.json');

const REPO = path.join(__dirname, '..');
const UX = path.join(REPO, 'scripts', 'ux.cjs');
const EXPECTED_SKILLS = 1;
const MAX_DESCRIPTION = 200;
const MAX_WORDS = 900;
/** The commands that a person types. */
const TYPED = ['approve', 'reject'];

const checkpoints = Object.keys(CHECKPOINTS);
const kinds = nodesSchema.properties.nodes.items.properties.kind.enum;
const types = featureSchema.properties.changeType.enum;
/** The known values of options, and of arguments by command and position. */
const OPTION_VALUES = {
  '--type': types,
  '--verdict': evidenceSchema.properties.verdict.enum,
  '--severity': findingSchema.properties.severity.enum,
  '--status': findingSchema.properties.status.enum,
};
const ARGUMENT_VALUES = {
  id: { 1: kinds }, request: { 2: checkpoints }, waive: { 2: checkpoints }, approve: { 2: checkpoints },
  evidence: { 2: Object.keys(EVIDENCE_COVERS) },
};
/** The known values in a table column with this heading. */
const COLUMN_VALUES = { '`--type`': types, Checkpoint: checkpoints, Kind: kinds };

/** A code block: its language and its text. */
const FENCE = /^ *```([^\n]*)\n(.*?)^ *```$/gms;

/** Paths are relative to the repository, with forward slashes. */
const filesBelow = (folder) => fs.readdirSync(path.join(REPO, folder), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(REPO, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
/** A checkout on Windows may have CRLF line endings. */
const read = (file) => fs.readFileSync(path.join(REPO, file), 'utf8').replaceAll('\r\n', '\n');

/** The folders in plugin.json, such as "skills/orchestration/". */
const listed = plugin.skills.map((folder) => path.posix.normalize(`${folder}/`));
const markdown = [...new Set(['skills', ...listed].flatMap(filesBelow))].filter((file) => file.endsWith('.md'));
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

/** The headings, in the form that links use. */
const headingsOf = (file) => [...read(file).replace(FENCE, '').matchAll(/^#+ (.+)$/gm)]
  .map(([, text]) => text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replaceAll(' ', '-'));

/** The cells of all tables, as {heading, cell}. */
function cellsIn(file) {
  const rows = read(file).split('\n').map((line) => /^\|(.+)\|$/.exec(line)?.[1].split('|').map((cell) => cell.trim()));
  let headings;
  return rows.flatMap((row, i) => {
    if (!row) return [];
    if (!rows[i - 1]) headings = row;
    return headings === row ? [] : row.map((cell, column) => ({ heading: headings[column], cell }));
  });
}

/** Every code span, and every line of a code block. */
function codeIn(file) {
  const text = read(file);
  const blockLines = [...text.matchAll(FENCE)].flatMap(([, , body]) => body.replace(/\\\n\s*/g, ' ').split('\n'));
  const spans = [...text.replace(FENCE, '').matchAll(/`([^`]+)`/g)].map(([, span]) => span.replace(/\s+/g, ' '));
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

  it('every link leads to a file and, with a #, to a heading in it', () => {
    assert.notEqual(markdown.length, 0);
    for (const file of markdown) {
      for (const [, target] of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^[a-z]+:/i.test(target)) continue;
        const [name, heading] = target.split('#');
        const linked = name ? path.posix.join(path.posix.dirname(file), name) : file;
        assert.ok(fs.existsSync(path.join(REPO, linked)), `${file} links to ${target}`);
        if (heading) assert.ok(headingsOf(linked).includes(heading), `${file} links to ${target}`);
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

  it('every checkpoint, check, type, kind and other fixed value in the texts exists', () => {
    const isPlaceholder = (value) => /^<.*>$/.test(value);
    let seen = 0;
    const check = (value, allowed, where) => {
      if (!allowed || value === undefined || isPlaceholder(value)) return;
      seen += 1;
      assert.ok(allowed.includes(value), `"${value}" in ${where} is not one of ${allowed.join(', ')}`);
    };
    for (const file of markdown) {
      for (const [command, ...args] of uxCalls(file)) {
        for (const [i, allowed] of Object.entries(ARGUMENT_VALUES[command] ?? {})) {
          check(args[i - 1], allowed, `"ux ${command}" in ${file}`);
        }
        const isFoundation = args[1] === 'foundation';
        if (ARGUMENT_VALUES[command]?.[2] === checkpoints) assert.equal(args[0] === 'project', isFoundation, `${command} ${args}`);
      }
      for (const code of codeIn(file)) {
        for (const [, option, value] of code.matchAll(/(--[a-z][\w-]*) ([^\s"]+)/g)) {
          check(value, OPTION_VALUES[option], `${option} in ${file}`);
        }
      }
      for (const { heading, cell } of cellsIn(file)) {
        for (const [, value] of cell.matchAll(/`([^`]+)`/g)) check(value, COLUMN_VALUES[heading], `"${heading}" in ${file}`);
      }
      for (const [command, name] of read(file).matchAll(/\/ux-superpowers:([\w-]*)/g)) check(name, TYPED, `${command} in ${file}`);
    }
    assert.notEqual(seen, 0);
  });

  it('every JSON example is valid, and every example ID is defined', () => {
    let examples = 0;
    for (const file of markdown) {
      const defined = new Set();
      const used = new Set(read(file).match(/\b[A-Z]+-[a-z0-9-]+-aaaa\b/g));
      for (const [, language, body] of read(file).matchAll(FENCE)) {
        if (language !== 'json') continue;
        examples += 1;
        const data = JSON.parse(body);
        const schema = SCHEMAS.find((one) => one.properties.schema.const === data.schema);
        assert.ok(schema, `${file}: no schema for ${data.schema}`);
        assert.deepEqual(validate(schema, data), [], `${file}: ${body}`);
        for (const { id, kind } of data.nodes ?? []) assert.equal(id.split('-')[0], kind, id);
        for (const { id, deps } of [...data.nodes ?? [], ...data.documents ?? []]) {
          defined.add(id);
          for (const dep of deps) used.add(dep);
        }
      }
      for (const id of used) assert.ok(defined.has(id), `${id} in ${file} is in no example`);
    }
    assert.notEqual(examples, 0);
  });
});
