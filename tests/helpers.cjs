'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/** Folders of this process that nobody has removed yet. */
const leftover = new Set();
/**
 * Removes a folder. On Windows a process that is just ending, or a virus scanner, can hold it for a moment, so
 * this tries for up to `patience` milliseconds. `maxRetries` of rmSync is no help: on Windows, Node 22 does not
 * wait between the tries.
 */
function removeFolder(folder, patience = 5000) {
  for (const end = Date.now() + patience; ;) {
    try {
      fs.rmSync(folder, { recursive: true, force: true });
      return;
    } catch (error) {
      if (!['EACCES', 'EBUSY', 'EPERM', 'ENOTEMPTY'].includes(error.code) || Date.now() >= end) throw error;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
}
const HOUR = 3_600_000;

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== 'ESRCH';
  }
}

/**
 * Removes the folders of test processes that were killed: then no cleanup of theirs runs, also not the one
 * at the exit. The name holds the process ID. The hour keeps a folder safe when that ID says nothing, as
 * between two containers with one folder for temporary files.
 */
function removeAbandoned() {
  for (const name of fs.readdirSync(os.tmpdir())) {
    const pid = Number(/^ux test (\d+) /.exec(name)?.[1]);
    const folder = path.join(os.tmpdir(), name);
    try {
      if (pid && !isRunning(pid) && Date.now() - fs.statSync(folder).mtimeMs > HOUR) removeFolder(folder, 0);
    } catch { /* Another test process removes it at the same time, or it stays until the next run. */ }
  }
}

function makeFolder() {
  if (!process.listeners('exit').includes(removeLeftover)) {
    process.on('exit', removeLeftover);
    removeAbandoned();
  }
  // The native real path resolves the macOS /tmp symlink and Windows short names.
  const folder = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `ux test ${process.pid} `)));
  leftover.add(folder);
  return folder;
}

/** For a test that ended before it could register its cleanup. */
function removeLeftover() {
  for (const folder of leftover) {
    try {
      removeFolder(folder);
    } catch { /* The next run removes it. */ }
  }
}

/** A temporary project on disk. Strings are written as they are, objects as JSON. */
function makeProject(files = {}) {
  const root = makeFolder();

  const write = (rel, content) => {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const isRaw = typeof content === 'string' || Buffer.isBuffer(content);
    fs.writeFileSync(file, isRaw ? content : JSON.stringify(content, null, 2) + '\n');
  };
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  const cleanup = () => {
    removeFolder(root);
    leftover.delete(root);
  };

  for (const [rel, content] of Object.entries(files)) write(rel, content);
  return { root, write, read, cleanup };
}

/**
 * The time of the fastest of three runs, in milliseconds. A busy computer slows single runs down, while
 * a slow algorithm slows all of them.
 */
async function quickest(run) {
  const times = [];
  for (let i = 0; i < 3; i += 1) {
    const start = performance.now();
    await run();
    times.push(performance.now() - start);
  }
  return Math.round(Math.min(...times));
}

/** A sample is at least this long, so that one interruption by another program does not decide it. */
const SAMPLE_MS = 20;
/** The larger size is this many times the smaller one. At only twice the size, a busy computer hides the difference. */
const GROWTH = 4;
/** Between work that grows in proportion, which gives about 4, and with the square, which gives about 16. */
const GROWTH_LIMIT = 8;
const ROUNDS = 20;

async function timeRuns(run, count) {
  const start = performance.now();
  for (let i = 0; i < count; i += 1) await run();
  return performance.now() - start;
}

/** How often `run` has to be run to take SAMPLE_MS. One interruption must not make a short run look long. */
async function runsPerSample(run, count = 1) {
  for (let i = 0; i < 3; i += 1) {
    if (await timeRuns(run, count) < SAMPLE_MS) return runsPerSample(run, 2 * count);
  }
  return count;
}

/**
 * How many times longer the work takes at four times the size: `small` does it at size n, `large` at size 4n.
 * The two take turns, so a busy computer slows both, and the fastest sample of each counts. A sample of
 * the small size runs it four times as often as one of the large size, so both samples are about as long and
 * equally likely to be interrupted. The rounds end early once nothing speaks against the code any more: one
 * run of `large` under `limit` ms, or after three rounds a ratio that is not too high. A busy computer can
 * keep either from showing for many rounds.
 */
async function growth(small, large, limit) {
  const count = Math.ceil(await runsPerSample(small) / GROWTH);
  let [best, bestLarge] = [Infinity, Infinity];
  const isDoubted = (round) => bestLarge >= limit && (round < 3 || bestLarge / best >= GROWTH_LIMIT);
  for (let round = 0; round < ROUNDS && isDoubted(round); round += 1) {
    const turns = [
      async () => { best = Math.min(best, await timeRuns(small, GROWTH * count) / (GROWTH * count)); },
      async () => { bestLarge = Math.min(bestLarge, await timeRuns(large, count) / count); },
    ];
    for (const turn of round % 2 ? turns.reverse() : turns) await turn();
  }
  return { ratio: bestLarge / best, small: best, large: bestLarge };
}

/**
 * `runOf(n)` gives a function that does the work at size n. Passes when a run at `size` takes less than `limit` ms: well above
 * what it takes on an idle computer, and below what a quadratic step takes. After three runs over it, the growth
 * from a quarter of the size decides: see growth(). So a slow or busy computer alone makes no test fail.
 */
async function assertGrowsInProportion(t, what, runOf, size, limit) {
  assert.ok(Number.isInteger(size / GROWTH), `${what}: the size is a number that can be divided by ${GROWTH}`);
  const [small, large] = [runOf(size / GROWTH), runOf(size)];
  let fastest = Infinity;
  for (let i = 0; i < 3 && fastest >= limit; i += 1) fastest = Math.min(fastest, await timeRuns(large, 1));
  t.diagnostic(`${what}: ${fastest.toFixed(2)} ms, limit ${limit} ms`);
  if (fastest < limit) return;
  const found = await growth(small, large, limit);
  if (found.large < limit) return;
  const text = `${what}: over ${limit} ms, and ${found.small.toFixed(2)} ms grows to ${found.large.toFixed(2)} ms `
    + `at ${GROWTH} times the size, ratio ${found.ratio.toFixed(2)}`;
  t.diagnostic(text);
  assert.ok(found.ratio < GROWTH_LIMIT, text);
}

const BASE = 'docs/ux-superpowers';
const HUMAN = { type: 'human', id: 'sam', assurance: 'local-prompt' };
const AGENT = { type: 'agent', id: 'agent:lead', assurance: 'none' };

const folderOf = (owner) => (owner === 'project' ? `${BASE}/project` : `${BASE}/features/${owner}`);
/** A screen has to say something about each of these states. */
const ALL_STATES = {
  default: 'The amount and the button Pay',
  loading: 'The button is busy',
  empty: { notApplicable: 'There is always an amount' },
  error: 'Says that nothing was charged',
  success: 'Goes on to the receipt',
  disabled: { notApplicable: 'The button always works' },
  'permission-denied': { notApplicable: 'Everyone may pay' },
  offline: 'Says that there is no connection',
  'partial-data': { notApplicable: 'The amount comes in one piece' },
  'destructive-action': { notApplicable: 'Nothing is deleted' },
};
const STEPS = [{ id: 'open', kind: 'start', text: 'Open the cart', next: ['paid'] }, { id: 'paid', kind: 'end', text: 'See the receipt', next: [] }];
/** A node whose kind is the first part of its ID. A screen comes with all its states, a flow with its steps. */
function makeNode(id, deps = [], more = {}) {
  const kind = id.split('-')[0];
  return { id, kind, title: id, deps, ...(kind === 'SCR' && { states: ALL_STATES }), ...(kind === 'FLOW' && { steps: STEPS }), ...more };
}
const nodesFile = (...nodes) => ({ schema: 'ux/nodes@1', nodes });

const projectFiles = () => ({
  [`${BASE}/config.json`]: { schema: 'ux/config@1' },
  [`${BASE}/project/frontend-architecture.md`]: '# Frontend architecture\n',
  [`${BASE}/project/tokens.json`]: nodesFile(makeNode('TOK-color-aaaa')),
  [`${BASE}/project/components.json`]: nodesFile(makeNode('CMP-button-aaaa', ['TOK-color-aaaa'])),
  'prototype/pay.html': '<form>Pay</form>\n',
  'src/PayForm.tsx': 'export const PayForm = () => null;\n',
});

/** One payment chain that meets every need of every checkpoint, apart from records. */
const featureFiles = (slug, changeType) => {
  const dir = folderOf(slug);
  return {
    [`${dir}/feature.json`]: {
      schema: 'ux/feature@1',
      slug,
      title: slug,
      changeType,
      sources: ['src/**'],
      documents: [
        { id: 'DOC-brief-aaaa', kind: 'brief', path: `${dir}/brief.md`, deps: [] },
        { id: 'DOC-blueprint-aaaa', kind: 'blueprint', path: `${dir}/blueprint.md`, deps: ['DOC-brief-aaaa'] },
      ],
    },
    [`${dir}/brief.md`]: '# Brief\n',
    [`${dir}/blueprint.md`]: '# Blueprint\n',
    [`${dir}/requirements.json`]: nodesFile(makeNode('REQ-pay-aaaa'), makeNode('US-pay-aaaa', ['REQ-pay-aaaa'])),
    [`${dir}/screens.json`]: nodesFile(
      makeNode('FLOW-pay-aaaa', ['US-pay-aaaa']),
      makeNode('SCR-pay-aaaa', ['FLOW-pay-aaaa', 'CMP-button-aaaa']),
    ),
    [`${dir}/design.json`]: nodesFile(
      makeNode('CMP-payform-aaaa', ['SCR-pay-aaaa', 'CMP-button-aaaa']),
      makeNode('PROTO-pay-aaaa', ['SCR-pay-aaaa'], { files: ['prototype/pay.html'] }),
    ),
    [`${dir}/handoff.json`]: nodesFile(
      makeNode('AC-pay-aaaa', ['REQ-pay-aaaa', 'SCR-pay-aaaa']),
      makeNode('PCMP-payform-aaaa', ['CMP-payform-aaaa'], { files: ['src/PayForm.tsx'] }),
    ),
  };
};

/**
 * A project with one complete feature and no records yet. Records get increasing times in the
 * past, so a later record is always later. `owner` is a feature slug or "project".
 */
function makeFeature({ slug = 'checkout', changeType = 'feature' } = {}) {
  // Loaded here so that the tests of the lower modules do not depend on these.
  const { loadFeature } = require('../scripts/lib/artifacts.cjs');
  const { coversFor } = require('../scripts/lib/derive.cjs');
  const { nodesForCheck } = require('../scripts/lib/gates.cjs');
  const { hashFile } = require('../scripts/lib/hash.cjs');
  const { writeRecord } = require('../scripts/lib/records.cjs');

  const project = makeProject({ ...projectFiles(), ...featureFiles(slug, changeType) });
  const { root, read, write } = project;
  let minutes = 0;
  const nextTime = () => new Date(Date.UTC(2026, 11, 1) + (minutes += 1) * 60_000).toISOString();
  /** Does not wait until the record is on disk, which costs the tests more than all else. records.test.cjs covers that. */
  const put = (owner, folder, record) => {
    const { fsyncSync } = fs;
    fs.fsyncSync = () => {};
    try {
      return writeRecord(path.join(root, folderOf(owner), folder), record);
    } finally {
      fs.fsyncSync = fsyncSync;
    }
  };

  /** Changes a JSON file in place: edit('screens.json', (data) => { ... }). */
  const edit = (name, change, owner = slug) => {
    const rel = `${folderOf(owner)}/${name}`;
    const data = JSON.parse(read(rel));
    change(data);
    write(rel, data);
  };
  const editNode = (name, id, fields, owner = slug) =>
    edit(name, (data) => Object.assign(data.nodes.find((node) => node.id === id), fields), owner);
  const addNodes = (name, nodes, owner = slug) => edit(name, (data) => data.nodes.push(...nodes), owner);
  const removeNode = (name, id, owner = slug) =>
    edit(name, (data) => { data.nodes = data.nodes.filter((node) => node.id !== id); }, owner);

  const typeOf = (owner) =>
    (owner === 'project' ? 'project' : JSON.parse(read(`${folderOf(owner)}/feature.json`)).changeType);
  /** The record as it is read back: a field that a test sets to undefined is not there. */
  const plain = (record) => JSON.parse(JSON.stringify(record));

  /** Records a human approval of everything the checkpoint covers now. `extra` replaces fields. */
  const decide = (owner, checkpoint, extra = {}) =>
    put(owner, 'decisions', plain({
      schema: 'ux/decision@1',
      decision: 'approve',
      feature: owner,
      checkpoint,
      covers: coversFor(root, owner, checkpoint),
      approver: HUMAN,
      at: nextTime(),
      ...(extra.decision === 'waive' && { changeType: typeOf(owner) }),
      ...extra,
    }));

  /** Records passing evidence for the current content. `extra` replaces fields. */
  const prove = (check, extra = {}, owner = slug) => {
    const nodes = [...loadFeature(root, owner).nodes.values()];
    const checked = nodesForCheck(check, nodes);
    const files = checked.filter((node) => node.kind === 'PCMP').flatMap((node) => node.data.files ?? []);
    return put(owner, 'evidence', {
      schema: 'ux/evidence@1',
      check,
      feature: owner,
      verdict: 'pass',
      covers: Object.fromEntries(checked.map((node) => [node.id, node.own])),
      sources: Object.fromEntries(files.map((file) => [file, hashFile(path.join(root, file))])),
      producer: { type: 'agent', id: 'reviewer-1', role: 'reviewer' },
      at: nextTime(),
      ...extra,
    });
  };

  const find = (extra = {}, owner = slug) =>
    put(owner, 'findings', {
      schema: 'ux/finding@1',
      id: 'FND-focus-aaaa',
      feature: owner,
      severity: 'critical',
      status: 'open',
      nodes: ['SCR-pay-aaaa'],
      evidence: 'The focus order skips the amount field',
      recommendation: 'Put the amount field first',
      at: nextTime(),
      ...extra,
    });

  const addFeature = (name, type = 'feature') => {
    for (const [rel, content] of Object.entries(featureFiles(name, type))) write(rel, content);
  };

  /** Everything up to and including the given checkpoint. */
  const passUpTo = (last = 'verified', owner = slug) => {
    const steps = {
      foundation: () => decide('project', 'foundation'),
      ...(typeOf(owner) === 'greenfield' && { brief: () => decide(owner, 'brief') }),
      structure: () => decide(owner, 'structure'),
      design: () => {
        prove('ux-critique', {}, owner);
        prove('accessibility-design', {}, owner);
        decide(owner, 'design');
      },
      handoff: () => decide(owner, 'handoff', { approver: AGENT }),
      verified: () => {
        for (const check of ['engineering-tests', 'frontend-review', 'ux-verification']) prove(check, {}, owner);
      },
    };
    for (const [name, run] of Object.entries(steps)) {
      run();
      if (name === last) return;
    }
  };

  return {
    ...project, slug, dir: folderOf(slug), nextTime,
    edit, editNode, addNodes, removeNode, decide, prove, find, addFeature, passUpTo,
  };
}

/** Everyone who wrote any version of the covered content, or null when that is not known for all of it. */
function authorsOf(root, covers) {
  const { authors, unknown } = require('../scripts/lib/events.cjs').authorship(root, covers);
  return unknown.length ? null : authors;
}

/** A feature whose checkpoints are all passed. */
function makeApprovedFeature(options) {
  const feature = makeFeature(options);
  feature.passUpTo('verified');
  return feature;
}

module.exports = {
  makeProject, removeFolder, quickest, assertGrowsInProportion, authorsOf, makeFeature, makeApprovedFeature, makeNode, nodesFile, ALL_STATES,
  HUMAN, AGENT,
};
