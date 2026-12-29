'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CHECKPOINTS, EVIDENCE_COVERS, REPAIRS, rulesOf } = require('../scripts/lib/gates.cjs');
const { skillFor } = require('../scripts/lib/next-skill.cjs');
const { validate } = require('../scripts/lib/schema.cjs');
const { makeProject } = require('./helpers.cjs');
const {
  ENTRY_SKILL, FENCE, HEADINGS, MAX_DESCRIPTION, MAX_ENTRY_WORDS, MAX_WORDS, countWords, linkProblems, read: readIn, readFrontmatter,
  skillProblems, titles,
} = require('./skill-checks.cjs');
const plugin = require('../.claude-plugin/plugin.json');
const catalog = require('../references/skill-catalog.json');
const SCHEMAS = ['accessibility-report', 'config', 'feature', 'nodes', 'usability'].map((name) => require(`../schemas/${name}.schema.json`));
const evidenceSchema = require('../schemas/evidence.schema.json');
const featureSchema = require('../schemas/feature.schema.json');
const findingSchema = require('../schemas/finding.schema.json');
const nodesSchema = require('../schemas/nodes.schema.json');

const REPO = path.join(__dirname, '..');
const UX = path.join(REPO, 'scripts', 'ux.cjs');
const STANDARD = 'docs/skill-standard.md';
/** For all 24 skills. */
const MAX_ALL_DESCRIPTIONS = 4800;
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

/** Paths are relative to the repository, with forward slashes. */
const filesBelow = (folder) => fs.readdirSync(path.join(REPO, folder), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(REPO, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
const read = (file) => readIn(REPO, file);

/** The folders in plugin.json, such as "skills/orchestration/". */
const listed = plugin.skills.map((folder) => path.posix.normalize(`${folder}/`));
const markdown = [...new Set(['skills', 'playbooks', ...listed].flatMap(filesBelow))].filter((file) => file.endsWith('.md'));
const skills = markdown.filter((file) => path.posix.basename(file) === 'SKILL.md');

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
  it('every skill is directly in a folder that plugin.json lists', () => {
    assert.notEqual(skills.length, 0);
    for (const folder of listed) assert.ok(fs.statSync(path.join(REPO, folder)).isDirectory(), folder);
    for (const file of skills) assert.ok(listed.includes(`${path.posix.dirname(path.posix.dirname(file))}/`), file);
  });

  it('every skill folder is in the catalog, under its module, and meets the standard', () => {
    const foldersIn = (folder) => fs.readdirSync(path.join(REPO, folder), { withFileTypes: true })
      .filter((entry) => entry.isDirectory()).map((entry) => `${folder}/${entry.name}`);
    const folders = foldersIn('skills').flatMap(foldersIn);
    assert.deepEqual(folders.map((folder) => `${folder}/SKILL.md`).sort(), [...skills].sort());
    assert.deepEqual(skills.flatMap((file) => skillProblems(REPO, file, catalog)), []);
  });

  // Claude Code cuts the list of skills when it gets too long, and other plugins need room too.
  it('all descriptions together are short', () => {
    const lengths = skills.map((file) => readFrontmatter(read(file)).fields.description.length);
    const sum = lengths.reduce((total, one) => total + one, 0);
    assert.ok(sum < MAX_ALL_DESCRIPTIONS, `${sum} characters`);
  });

  it('every link leads to a file and, with a #, to a heading in it', () => {
    assert.notEqual(markdown.length, 0);
    assert.deepEqual([...markdown, STANDARD].flatMap((file) => linkProblems(REPO, file)), []);
  });

  it('the rule for when to stop reviewing is short, stands once, and every skill that starts reviews links to it', () => {
    const rule = 'skills/orchestration/using-ux-superpowers/references/review-rounds.md';
    assert.ok(countWords(read(rule)) <= 400, `${countWords(read(rule))} words`);
    for (const name of ['ux/prototype-design', 'ux/ux-verification', 'frontend/design-to-code']) {
      assert.match(read(`skills/${name}/SKILL.md`), /\]\(\.\.\/\.\.\/orchestration\/using-ux-superpowers\/references\/review-rounds\.md\)/, name);
    }
    // A small failure of WCAG can mean `fail` too, so "critical and major" would leave it open.
    const others = ['skills/ux/prototype-design/SKILL.md', 'skills/ux/ux-verification/references/recording.md',
      'skills/orchestration/using-ux-superpowers/references/file-formats.md'];
    for (const file of [rule, ...others]) assert.match(read(file).replace(/\s+/g, ' '), /each finding that means `fail`/, file);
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

describe('the checks of a skill', () => {
  const UX_BRIEF = 'skills/ux/ux-brief/SKILL.md';
  const sections = (names) => names.map((name) => `## ${name}\n\nText.\n`).join('\n');
  const skill = ({ name = 'ux-brief', description = 'Use when a brief is missing.', body = sections(HEADINGS) } = {}) =>
    `---\nname: ${name}\ndescription: "${description}"\n---\n\n# Title\n\n${body}`;
  const folderWith = (t, files) => {
    const { root, cleanup } = makeProject(files);
    t.after(cleanup);
    return root;
  };
  const exampleOf = (file) => `${path.posix.dirname(file)}/references/example.md`;
  const problemsOf = (t, text, file = UX_BRIEF) =>
    skillProblems(folderWith(t, { [file]: text, [exampleOf(file)]: '# Example\n' }), file, catalog).join('\n');

  it('a good skill has no problems, also with Windows line endings and at the limits', (t) => {
    assert.equal(problemsOf(t, skill()), '');
    assert.equal(problemsOf(t, skill().replaceAll('\n', '\r\n')), '');
    const words = 'word '.repeat(MAX_WORDS - countWords(skill()));
    assert.equal(problemsOf(t, skill({ body: `${sections(HEADINGS)}\n${words}` })), '');
    assert.equal(problemsOf(t, skill({ description: 'a'.repeat(MAX_DESCRIPTION) })), '');
  });

  it('a skill outside the catalog, its module or its folder is a problem', (t) => {
    assert.match(problemsOf(t, skill({ name: 'ux-magic' }), 'skills/ux/ux-magic/SKILL.md'), /ux-magic is not in the catalog/);
    assert.match(problemsOf(t, skill(), 'skills/frontend/ux-brief/SKILL.md'), /belongs to the module ux/);
    assert.match(problemsOf(t, skill({ name: 'brief' })), /the name is "brief", but the folder is "ux-brief"/);
    assert.match(problemsOf(t, skill(), 'skills/ux-brief/SKILL.md'), /is not in skills\/<module>\/<name>/);
  });

  it('a text or description that is missing or too long is a problem', (t) => {
    assert.match(problemsOf(t, sections(HEADINGS)), /has no frontmatter/);
    assert.match(problemsOf(t, skill().replace(/description:.*\n/, '')), /has no description/);
    assert.match(problemsOf(t, skill().replace(/"Use.*"/, 'Use for: this')), /cannot read "description: Use for: this"/);
    assert.match(problemsOf(t, skill({ description: 'a'.repeat(MAX_DESCRIPTION + 1) })), /has 201 characters/);
    assert.match(problemsOf(t, skill({ body: sections(HEADINGS) + 'word '.repeat(MAX_WORDS) })), /has 9\d\d words/);
  });

  it('a heading that is missing, moved or added is a problem, except in the entry skill', (t) => {
    const [needs, act, ...rest] = HEADINGS;
    for (const names of [[], [needs, ...rest], [act, needs, ...rest], [...HEADINGS, 'Notes']]) {
      assert.match(problemsOf(t, skill({ body: sections(names) })), /the headings are/, names.join());
    }
    assert.equal(problemsOf(t, skill({ body: `${sections(HEADINGS)}\n### Notes\n\n\`\`\`md\n## Example\n\`\`\`\n` })), '');
    const entry = skill({ name: 'using-ux-superpowers', body: sections(['Limits']) });
    assert.equal(problemsOf(t, entry, ENTRY_SKILL), '');
    const words = 'word '.repeat(MAX_ENTRY_WORDS - countWords(entry));
    assert.equal(problemsOf(t, entry + words, ENTRY_SKILL), '');
    assert.match(problemsOf(t, `${entry}${words}word`, ENTRY_SKILL), /has 1001 words/);
  });

  it('a skill without its example is a problem, except the entry skill', (t) => {
    const problemsWithout = (file, text) => skillProblems(folderWith(t, { [file]: text }), file, catalog);
    assert.deepEqual(problemsWithout(UX_BRIEF, skill()), [`${UX_BRIEF}: has no references/example.md`]);
    assert.deepEqual(problemsWithout('skills/orchestration/using-ux-superpowers/SKILL.md', skill({ name: 'using-ux-superpowers' })), []);
  });

  it('a link to a missing file or heading is a problem', (t) => {
    const body = '[a](references/example.md) [b](references/example.md#the-end) [c](https://example.com) [d](#title)'
      + ' [e](references/none.md) [f](references/example.md#none)';
    const root = folderWith(t, { [UX_BRIEF]: skill({ body }), 'skills/ux/ux-brief/references/example.md': '# The end\n' });
    assert.deepEqual(linkProblems(root, UX_BRIEF),
      [`${UX_BRIEF} links to references/none.md`, `${UX_BRIEF} links to references/example.md#none`]);
  });
});

describe('the skill catalog', () => {
  /** The first column of the table under a heading of the architecture. */
  const namesUnder = (title) => {
    const part = read('docs/architecture.md').split(/^## /m).find((text) => text.startsWith(title));
    return part.split(/^### /m)[0].split('\n').flatMap((line) => /^\| ([a-z-]+) \|/.exec(line)?.[1] ?? []);
  };
  // The last three are added to the schema by the other half of the same task.
  const known = new Set([...kinds, 'NAV', 'WIRE', 'COPY']);
  const isDocument = (item) => /^[a-z][a-z-]*\.(?:md|json|html)$/.test(item);
  /** What a skill can need that no skill writes: the project has it. */
  const FROM_PROJECT = ['running app'];
  /** All inputs of a skill. `oneOf` is there only when any one of several inputs is enough. */
  const inputsOf = ({ reads, oneOf = [], optional }) => [...reads, ...oneOf, ...optional];
  /** The checks whose evidence a skill leads to. An agent does the frontend review without a skill. */
  const checks = Object.keys(EVIDENCE_COVERS).filter((check) => check !== 'frontend-review');

  it('has the skills and agents of the architecture', () => {
    assert.equal(catalog.length, 24);
    assert.deepEqual(catalog.map(({ name }) => name), namesUnder('8. Skills'));
    const agents = namesUnder('9. Agents');
    assert.equal(agents.length, 10);
    for (const { name, module, agent } of catalog) {
      assert.ok(['orchestration', 'ux', 'frontend'].includes(module), name);
      if (module === 'orchestration') assert.equal(agent, null);
      else assert.ok(agents.includes(agent), `${name}: ${agent}`);
    }
    const inModule = (wanted) => catalog.filter(({ module }) => module === wanted).length;
    assert.deepEqual(['orchestration', 'ux', 'frontend'].map(inModule), [1, 16, 7]);
  });

  it('names only files, node kinds and results that exist, each once', () => {
    for (const skill of catalog) {
      const { name, reads, oneOf, optional, writes, records } = skill;
      const fields = ['name', 'module', 'agent', 'reads', ...(oneOf ? ['oneOf'] : []), 'optional', 'writes', 'records'];
      assert.deepEqual(Object.keys(skill), fields);
      assert.ok(!oneOf || oneOf.length > 1, `${name}: a choice needs two inputs`);
      const isItem = (item) => known.has(item) || isDocument(item);
      for (const item of inputsOf(skill)) assert.ok(isItem(item) || FROM_PROJECT.includes(item), `${name}: ${item}`);
      // Folders with one numbered file for each report. Whoever saves it, it is the result of the skill.
      for (const item of writes) assert.ok(isItem(item) || ['accessibility/', 'usability/'].includes(item), `${name}: ${item}`);
      for (const item of records) assert.ok([...checks, 'finding'].includes(item), `${name}: ${item}`);
      for (const list of [inputsOf(skill), writes, records]) assert.equal(new Set(list).size, list.length, name);
      assert.ok(writes.length + records.length, `${name} has no result`);
    }
  });

  it('every required input is there before the skill, also when only one module is on', () => {
    for (const modules of [['ux', 'frontend'], ['ux'], ['frontend']]) {
      const there = new Set(FROM_PROJECT);
      let waiting = catalog.filter(({ module }) => module === 'orchestration' || modules.includes(module));
      for (;;) {
        const ready = waiting.filter(({ reads }) => reads.every((item) => there.has(item)));
        if (!ready.length) break;
        for (const item of ready.flatMap(({ writes }) => writes)) there.add(item);
        waiting = waiting.filter((skill) => !ready.includes(skill));
      }
      assert.deepEqual(waiting.map(({ name }) => name), [], `cannot start with ${modules}`);
    }
  });

  it('every input is written by some skill or exists in the project', () => {
    const written = new Set([...FROM_PROJECT, ...catalog.flatMap(({ writes }) => writes)]);
    for (const skill of catalog) {
      for (const item of inputsOf(skill)) assert.ok(written.has(item), `${skill.name}: nothing writes ${item}`);
    }
  });

  it('a review or a test with people can start on an existing interface, without a brief or a prototype', () => {
    const there = ['SCR', 'running app'];
    for (const name of ['ux-critique', 'accessibility-review', 'usability-testing']) {
      const { reads, oneOf } = catalog.find((skill) => skill.name === name);
      assert.deepEqual(reads.filter((item) => !there.includes(item)), [], name);
      assert.ok(oneOf?.some((item) => there.includes(item)), name);
    }
  });

  it('a skill that stores numbered reports in a folder names that folder as its result', () => {
    const folders = catalog.flatMap(({ name, writes }) => writes.filter((item) => item.endsWith('/')).map((item) => [name, item]));
    assert.deepEqual(folders, [['accessibility-review', 'accessibility/'], ['usability-testing', 'usability/']]);
  });

  it('what a repair or an emergency needs can start with only the running app and the code', () => {
    const isThere = (item) => FROM_PROJECT.includes(item);
    for (const changeType of [...REPAIRS, 'emergency']) {
      const rules = rulesOf('verified', { changeType, modules: ['ux', 'frontend'], touchesComponent: true });
      const names = rules.map((rule) => skillFor({ kind: 'check', rule }, { changeType })).filter(Boolean);
      assert.deepEqual(names, ['frontend-testing', 'ux-verification'], changeType);
      for (const { name, reads, oneOf } of catalog.filter((skill) => names.includes(skill.name))) {
        assert.ok(reads.every(isThere) && (oneOf?.some(isThere) ?? true), `${name} cannot start in a ${changeType}`);
      }
    }
  });

  it('one skill leads to each check, and it reads all that the evidence has to cover', () => {
    for (const check of checks) {
      const [skill, ...others] = catalog.filter(({ records }) => records.includes(check));
      assert.ok(skill && !others.length, check);
      const need = { kind: 'check', id: check, rule: { check: 'evidence', name: check } };
      assert.equal(skillFor(need, { changeType: 'feature' }), skill.name);
      for (const kind of EVIDENCE_COVERS[check]) {
        // A document of the kind prototype stands in for a PROTO node.
        const item = kind === 'prototype' ? 'PROTO' : kind;
        assert.ok(inputsOf(skill).includes(item), `${skill.name} does not read ${item}`);
      }
    }
  });

  it('a skill that writes a document of the feature also lists it in feature.json', () => {
    const documents = featureSchema.properties.documents.items.properties.kind.enum.map((kind) => `${kind}.md`);
    const writers = catalog.filter(({ writes }) => writes.some((item) => documents.includes(item)));
    assert.notEqual(writers.length, 0);
    for (const { name, writes } of writers) assert.ok(writes.includes('feature.json'), name);
  });
});

/** Each of these led the agent that redesigned examples/room-booking the wrong way. */
describe('what the second walk through the booking example taught', () => {
  const textOf = (file) => read(file).replace(/\s+/g, ' ');

  it('the handoff also asks what an answer means that fits none of the cases', () => {
    assert.match(textOf('skills/ux/ux-handoff/SKILL.md'), /a successful answer that fits none of your cases.*Name for each reason the state that shows it\. If none does, see "Stop when"/);
  });

  it('an open question is settled before the signature that its answer would end, and two codes need two messages, in an order', () => {
    assert.match(textOf('skills/orchestration/using-ux-superpowers/references/file-formats.md'), /Settle first every open question whose answer would change a state, or anything else that is signed here/);
    assert.match(textOf('skills/orchestration/using-ux-superpowers/references/file-formats.md'), /two messages, first the code for `structure`, then the one for `foundation`/);
  });

  it('an ID that is right can be unknown, when no hook ran in the session', () => {
    assert.match(textOf('skills/orchestration/using-ux-superpowers/references/file-formats.md'), /unknown although it is right: no hook ran in this session/);
  });

  it('a clock that the test moves waits for the answers that are on their way', () => {
    assert.match(textOf('profiles/react-vite/testing.md'), /before you move the clock\*\* of the page \(`page\.clock`\), except where the test is about an answer that does not come/);
  });

  it('a critical finding in block mode has a way out that a person signs', () => {
    const text = textOf('skills/ux/ux-verification/references/recording.md');
    assert.match(text, /ux waive <feature> design --reason/);
    assert.match(text, /\/ux-superpowers:approve <code>/);
  });

  it('a redesign says where findings stand without an audit, and what it takes over from the old feature gets new IDs', () => {
    assert.match(textOf('playbooks/redesign.md'), /Findings that the person tells you stand in `brief\.md`/);
    assert.match(textOf('playbooks/redesign.md'), /And the requirements, kept ones with new IDs/);
    assert.match(textOf('skills/orchestration/using-ux-superpowers/references/old-feature.md'), /with an ID of its own.*Hand the code over after the handoff of the redesign has passed/);
  });
});

describe('the skill standard', () => {
  it('is short and explains the headings and limits that the checks use', () => {
    const text = read(STANDARD);
    assert.ok(countWords(text) <= 1000, `${countWords(text)} words`);
    assert.deepEqual(titles(text, '###').filter((title) => HEADINGS.includes(title)), HEADINGS);
    for (const limit of [`${MAX_DESCRIPTION} characters`, `${MAX_WORDS} words`, `the entry skill ${MAX_ENTRY_WORDS}`]) assert.ok(text.includes(limit), limit);
  });
});
