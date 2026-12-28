'use strict';

// What the tests of `ux check` share: real repositories and ways to read the result.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { runCheck } = require('../scripts/lib/check.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { makeFeature, makeApprovedFeature, makeNode } = require('./helpers.cjs');

const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');
const DOCS = 'docs/ux-superpowers';
const CONFIG = `${DOCS}/config.json`;
const UI = { include: ['**/*.tsx'] };
const FORM = 'src/PayForm.tsx';
const NEW_PAGE = 'src/Refund.tsx';
const BUTTON = 'src/ui/Button.tsx';
const OTHER = 'src/Other.tsx';

// ---- repositories

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function commit(cwd, message = 'change') {
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-qm', message, '--allow-empty');
}

// Written at once, because every call of git starts a process.
const GIT_CONFIG = `[user]
\tname = Test
\temail = test@example.invalid
[commit]
\tgpgsign = false
[core]
\tautocrlf = false
[maintenance]
\t# Otherwise every commit starts another git process to look for work, which triples its time on Windows.
\tauto = false
`;

/** Everything committed on main, then a branch "work" for the change. */
function startRepository(folder) {
  git(folder, 'init', '-q', '--template=', '-b', 'main');
  fs.appendFileSync(path.join(folder, '.git/config'), GIT_CONFIG);
  commit(folder, 'base');
  git(folder, 'checkout', '-qb', 'work');
}

/** What tests do to a project, on top of the helpers. */
function extend(project) {
  const { root, write, read } = project;
  const remove = (rel) => fs.rmSync(path.join(root, rel), { recursive: true, force: true });
  const move = (from, to) => {
    fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
    fs.renameSync(path.join(root, from), path.join(root, to));
  };
  const configure = ({ enforcement, ui, approvals } = {}) =>
    write(CONFIG, { schema: 'ux/config@1', enforcement, approvals, ui: { ...UI, ...ui } });
  /** Passing evidence of one check that names the files, with everything else the feature has. */
  const cover = (slug, files, check = 'engineering-tests') =>
    project.prove(check, { sources: Object.fromEntries(files.map((file) => [file, hashFile(path.join(root, file))])) }, slug);
  /** A further feature: its feature.json only, so it has no nodes. */
  const addPlain = (slug, changeType, sources = ['src/**']) =>
    write(`${DOCS}/features/${slug}/feature.json`,
      { schema: 'ux/feature@1', slug, title: slug, changeType, sources, documents: [] });
  const addSharedButton = () => {
    write(BUTTON, 'export const Button = () => null;\n');
    project.addNodes('components.json',
      [makeNode('PCMP-button-aaaa', ['CMP-button-aaaa'], { files: [BUTTON] })], 'project');
    project.decide('project', 'foundation');
  };
  return Object.assign(project, { remove, move, configure, cover, addPlain, addSharedButton, readText: read });
}

const BLOCK = { enforcement: 'block' };
const templates = new Map();
process.on('exit', () => templates.forEach((template) => template.cleanup()));

/** One repository for each kind of project that a test file uses: init and the first commit cost the most. */
function templateOf(make, options) {
  const key = `${make.name} ${JSON.stringify(options)}`;
  if (!templates.has(key)) {
    const template = extend(make(options));
    template.configure(BLOCK);
    startRepository(template.root);
    templates.set(key, template);
  }
  return templates.get(key);
}

/** A copy of the template, with the helpers of a feature bound to it. */
function copyOf(template, options) {
  const project = extend(makeFeature(options));
  for (const name of fs.readdirSync(project.root)) fs.rmSync(path.join(project.root, name), { recursive: true });
  fs.cpSync(template.root, project.root, { recursive: true });
  // Its records must be dated after those that came with the copy.
  const latest = template.nextTime();
  while (project.nextTime() < latest);
  return project;
}

/** Puts main on the commit of "work" without starting git, which the tests do often enough. */
const moveMain = (folder) =>
  fs.copyFileSync(path.join(folder, '.git/refs/heads/work'), path.join(folder, '.git/refs/heads/main'));

/** A project whose state on main is what `prepare` leaves, then the branch "work". */
function setup(t, { make = makeApprovedFeature, config = BLOCK, prepare, ...options } = {}) {
  const project = copyOf(templateOf(make, options), options);
  t.after(project.cleanup);
  if (prepare || config !== BLOCK) {
    project.configure(config);
    prepare?.(project);
    commit(project.root, 'base');
    moveMain(project.root);
  }
  return project;
}

/** Commits what is on disk and judges the branch against main. */
function check(project, approvers = []) {
  commit(project.root);
  return runCheck(project.root, { base: 'main', approvers });
}

/** Makes the branch the new main, as merging it would. */
function merge(project) {
  commit(project.root);
  moveMain(project.root);
}

const CLEAN = { ok: true, errors: [], warnings: [] };
const assertClean = (result) => assert.deepEqual({ ...result, project: undefined }, { ...CLEAN, project: undefined });
const text = (result) => [...result.errors, ...result.warnings].join('\n');

/** The list `kind` has a message that matches every pattern, and the outcome fits. */
function assertReported(result, kind, ...patterns) {
  assert.equal(result.ok, result.errors.length === 0);
  assert.ok(result[kind].some((line) => patterns.every((pattern) => line.includes(pattern))),
    `no ${kind} with ${patterns.join(' + ')} in:\n${text(result)}`);
}

const assertNotReported = (result, pattern) => assert.ok(!text(result).includes(pattern), text(result));

const recordFile = (project, folder, owner = 'features/checkout') =>
  `${DOCS}/${owner}/${folder}/${fs.readdirSync(path.join(project.root, DOCS, owner, folder))[0]}`;

const editForm = (project, body = '<form />') => project.write(FORM, `export const PayForm = () => ${body};\n`);

/** Records evidence again for everything that checkout's verification needs. */
function reverify(project, slug = 'checkout') {
  for (const name of ['engineering-tests', 'frontend-review', 'ux-verification']) project.prove(name, {}, slug);
}

// ---- claims that move

const rewrite = (project) => editForm(project, '<form>new</form>');
const rewriteButton = (project) => project.write(BUTTON, 'export const Button = () => <button />;\n');
const claimBySources = (project, sources, slug) => project.edit('feature.json', (data) => { data.sources = sources; }, slug);
const claimByContract = (project, files, slug) => project.editNode('handoff.json', 'PCMP-payform-aaaa', { files }, slug);

/**
 * On main: checkout claims the form by its contract alone, and the verified feature refund has
 * nothing to do with it, unless `sources` says so.
 */
const setupTwo = (t, sources = [NEW_PAGE]) => setup(t, {
  prepare: (p) => {
    p.write(OTHER, 'x\n');
    p.write(NEW_PAGE, 'x\n');
    claimBySources(p, []);
    p.addFeature('refund');
    claimBySources(p, sources, 'refund');
    claimByContract(p, [NEW_PAGE], 'refund');
    p.passUpTo('verified', 'refund');
  },
});

module.exports = {
  DOCS, CONFIG, UI, FORM, NEW_PAGE, BUTTON, UX, git, commit, startRepository, extend, setup,
  check, merge, CLEAN, assertClean, assertReported, assertNotReported, recordFile, editForm, reverify,
  OTHER, rewrite, rewriteButton, claimBySources, claimByContract, setupTwo,
};
