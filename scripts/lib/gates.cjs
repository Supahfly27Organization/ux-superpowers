'use strict';

const { ARCHITECTURE_FILE } = require('./artifacts.cjs');
const { samePath } = require('./paths.cjs');

const DESIGNED = ['greenfield', 'feature', 'redesign'];
const REPAIRS = ['bugfix', 'refactor'];

/**
 * The checkpoints in order, with the internal gates (G0 to G6, F0 to F6) that each part decides.
 * - `covers`: the type of each covered node. A document has the type written in feature.json.
 * - `needs`: what must hold besides approvals. `module` limits a need to projects with that module.
 *   `repairs` limits it for bug fixes and refactors: "never", or "component" for changes that touch
 *   a component with an approval. Without it the need always applies.
 */
const CHECKPOINTS = {
  foundation: {
    appliesTo: ['project'],
    scope: 'project',
    covers: { TOK: ['F0'], CMP: ['F0'], PCMP: ['F0'], API: ['F0'], architecture: ['F0'] },
    needs: [],
  },
  structure: {
    appliesTo: DESIGNED,
    scope: 'feature',
    covers: {
      REQ: ['G0'], US: ['G0'], requirements: ['G0'], brief: ['G1'], blueprint: ['G1'], FLOW: ['G2'], SCR: ['G2'],
    },
    needs: [
      { check: 'requirement', gates: ['G0'] },
      { check: 'document', kind: 'brief', gates: ['G1'] },
      { check: 'document', kind: 'blueprint', gates: ['G1'] },
      { check: 'requirementsReached', by: ['SCR', 'FLOW'], gates: ['G1'] },
    ],
  },
  design: {
    appliesTo: DESIGNED,
    scope: 'feature',
    after: 'structure',
    covers: { PROTO: ['G3'], prototype: ['G3'], CMP: ['G3'], TOK: ['G3'] },
    needs: [
      { check: 'prototype', gates: ['G3'] },
      { check: 'evidence', name: 'ux-critique', gates: ['G4'] },
      { check: 'evidence', name: 'accessibility-design', gates: ['G4'] },
      { check: 'noCriticalFinding', gates: ['G4'] },
    ],
  },
  handoff: {
    appliesTo: DESIGNED,
    scope: 'feature',
    after: 'design',
    covers: { AC: ['G5'], PCMP: ['G5', 'F1'], API: ['G5', 'F1'] },
    needs: [
      { check: 'requirementsReached', by: ['AC'], gates: ['G5'] },
      { check: 'screensHaveComponents', gates: ['G5'] },
      { check: 'componentsHaveFiles', gates: ['G5'] },
      { check: 'architecture', module: 'frontend', gates: ['F0'] },
    ],
  },
  verified: {
    appliesTo: [...DESIGNED, ...REPAIRS, 'emergency'],
    scope: 'feature',
    after: 'handoff',
    covers: {},
    needs: [
      // F2 (implementation complete) has no record of its own: a passing build and test run shows it.
      { check: 'evidence', name: 'engineering-tests', gates: ['F2', 'F3', 'F6'] },
      { check: 'evidence', name: 'frontend-review', gates: ['F4', 'F6'], repairs: 'never' },
      { check: 'evidence', name: 'ux-verification', gates: ['F5', 'G6', 'F6'], repairs: 'component' },
      { check: 'noCriticalFinding', gates: ['F6'] },
    ],
  },
};
const ORDER = Object.keys(CHECKPOINTS);

/** The types of feature nodes that evidence of each check must cover. */
const EVIDENCE_COVERS = {
  'ux-critique': ['SCR', 'PROTO', 'prototype', 'CMP', 'TOK'],
  'accessibility-design': ['SCR', 'PROTO', 'prototype', 'CMP', 'TOK'],
  'engineering-tests': ['AC', 'PCMP'],
  'frontend-review': ['PCMP'],
  'ux-verification': ['SCR', 'PROTO', 'prototype', 'AC', 'PCMP'],
};

/** Checks of the built interface. Their evidence must name the files of the components it covers. */
const NEEDS_FILES = new Set(['engineering-tests', 'frontend-review', 'ux-verification']);

const typeOf = (node) => (node.kind === 'DOC' ? node.data.kind : node.kind);

/** The one checkpoint whose approval covers the node, or null. */
function checkpointOf(node) {
  const covers = (name) => CHECKPOINTS[name].scope === node.scope && Object.hasOwn(CHECKPOINTS[name].covers, typeOf(node));
  return ORDER.find(covers) ?? null;
}

/** The feature nodes that evidence of this check must cover. */
function nodesForCheck(check, nodes) {
  const types = EVIDENCE_COVERS[check] ?? [];
  return nodes.filter((node) => node.scope === 'feature' && types.includes(typeOf(node)));
}

/** Every node ID that can be reached from the start by following next(id). */
function reach(start, next) {
  const found = new Set([start]);
  for (const id of found) for (const other of next(id)) found.add(other);
  found.delete(start);
  return found;
}

/**
 * True when one of the good records is later than every bad one. Times are compared as times;
 * at the same moment, or with an impossible date, the bad record counts.
 */
const outlasts = (good, bad) =>
  good.some((g) => bad.every((b) => Date.parse(b.at) < Date.parse(g.at)));

const latest = (records) => records.reduce((a, b) => (Date.parse(b.at) < Date.parse(a.at) ? a : b));

/** What differs between an evidence record and the current content. */
function outdated(record, state) {
  const nodes = Object.entries(record.covers).filter(([id, own]) => state.nodes.get(id)?.own !== own);
  const files = Object.entries(record.sources).filter(([rel, hash]) => state.fileHash(rel) !== hash);
  return [...nodes, ...files].map(([name]) => name);
}

const namesNothing = (record) => !Object.keys(record.covers).length && !Object.keys(record.sources).length;

/** The nodes and files that evidence of this check must name and that the record leaves out. */
function gapsIn(record, check, required) {
  const nodes = required.filter((node) => !Object.hasOwn(record.covers, node.id)).map((node) => node.id);
  if (!NEEDS_FILES.has(check)) return nodes;
  const sources = Object.keys(record.sources);
  const files = required.filter((node) => node.kind === 'PCMP').flatMap((node) => node.data.files ?? []);
  return [...nodes, ...new Set(files.filter((file) => !sources.some((source) => samePath(source, file))))];
}

/** Explains why a record cannot be closed yet. Otherwise empty. */
const futureNote = (record, state) =>
  (Date.parse(record.at) > state.now ? `. It is dated ${record.at}, in the future, so only a record after that date closes it` : '');

/** A failure counts until a later pass, also when the content it was about has changed since. */
function checkEvidence({ name }, state) {
  const records = state.evidence.filter((record) => record.check === name);
  const failures = records.filter((record) => record.verdict !== 'pass');
  const passes = records.filter((record) => record.verdict === 'pass' && !namesNothing(record) && outlasts([record], failures));
  const required = DESIGNED.includes(state.changeType) ? nodesForCheck(name, [...state.nodes.values()]) : [];
  const current = passes.filter((record) => !outdated(record, state).length);

  if (current.some((record) => !gapsIn(record, name, required).length)) return { missing: [] };
  if (current.length) {
    const names = gapsIn(latest(current), name, required).join(', ');
    return { missing: [`The ${name} evidence does not cover ${names}: run it again for everything`] };
  }
  if (passes.length) {
    const names = outdated(latest(passes), state).join(', ');
    return { missing: [`The ${name} evidence is out of date, because this changed: ${names}. Run it again`], lapsed: true };
  }
  if (failures.length) {
    const last = latest(failures);
    return { missing: [`The latest ${name} result is "${last.verdict}": solve the cause and run it again${futureNote(last, state)}`] };
  }
  return { missing: [`There is no ${name} evidence for the current content: run the check and record its result`] };
}

const isOpenCritical = (finding) => finding.severity === 'critical' && finding.status !== 'fixed';

/** A critical finding is closed only by a later record that says it is fixed or no longer critical. */
function openCriticalFindings(findings) {
  return [...Map.groupBy(findings, (record) => record.id).values()].flatMap((records) => {
    const open = records.filter(isOpenCritical);
    const isClosed = outlasts(records.filter((record) => !isOpenCritical(record)), open);
    return open.length && !isClosed ? [latest(open)] : [];
  });
}

/** The entry of `neverWaive` that forbids a waiver of the checkpoint: its name or that of a check it needs. */
function neverWaivedBy(checkpoint, neverWaive) {
  const names = [checkpoint, ...CHECKPOINTS[checkpoint].needs.map((need) => need.name)];
  return neverWaive.find((name) => names.includes(name)) ?? null;
}

const ofType = (state, ...types) =>
  [...state.nodes.values()].filter((node) => node.scope === 'feature' && types.includes(typeOf(node)));

/** One function per `check` in the table. Each returns what is missing, as sentences for people. */
const CHECKS = {
  evidence: checkEvidence,

  noCriticalFinding: (need, state) => ({
    missing: openCriticalFindings(state.findings).map((finding) =>
      `Critical finding ${finding.id} is open for ${finding.nodes.join(', ') || 'this feature'}: `
        + `${finding.recommendation}${futureNote(finding, state)}`),
  }),

  requirement: (need, state) => ({
    missing: ofType(state, 'REQ').length ? [] : ['There is no requirement: add at least one REQ node'],
  }),

  document: ({ kind }, state) => ({
    missing: ofType(state, kind).length ? [] : [`There is no ${kind}: write it and list it under documents in feature.json`],
  }),

  prototype: (need, state) => {
    const empty = ofType(state, 'PROTO').filter((node) => !node.data.files?.length);
    if (empty.length) {
      return { missing: empty.map((node) => `${node.id} in ${node.file} lists no files: add the prototype files`) };
    }
    const found = ofType(state, 'PROTO', 'prototype').length;
    return { missing: found ? [] : ['There is no prototype: add a PROTO node with its files'] };
  },

  requirementsReached: ({ by }, state) => {
    const later = ofType(state, ...by).map((node) => node.id);
    const lost = ofType(state, 'REQ').filter((node) => {
      if (node.data.outOfScope === true) return false;
      const reached = reach(node.id, state.dependents);
      return !later.some((id) => reached.has(id));
    });
    const kinds = by.join(' or ');
    return {
      missing: lost.map((node) => `No ${kinds} depends on ${node.id}: add one, or mark the requirement "outOfScope": true`),
    };
  },

  screensHaveComponents: (need, state) => {
    const isComponent = (id) => state.nodes.get(id)?.kind === 'CMP';
    const bare = ofType(state, 'SCR').filter((node) =>
      ![...reach(node.id, state.dependencies), ...reach(node.id, state.dependents)].some(isComponent));
    return { missing: bare.map((node) => `${node.id} in ${node.file} has no component: connect a CMP node with it`) };
  },

  componentsHaveFiles: (need, state) => ({
    missing: ofType(state, 'PCMP').filter((node) => !node.data.files?.length)
      .map((node) => `${node.id} in ${node.file} lists no files: add the source files of the component`),
  }),

  architecture: (need, state) => {
    const documents = [...state.nodes.values()].filter((node) => node.scope === 'project' && typeOf(node) === 'architecture');
    if (!documents.length) return { missing: [`There is no project/${ARCHITECTURE_FILE}: write it and have it approved`] };
    const open = documents.filter((node) => state.results.get(node.id).status !== 'approved');
    return { missing: open.map((node) => `${node.file} is not approved: approve the project foundation`) };
  },
};

/** The needs of a checkpoint that apply to this change and this project. */
function needsOf(checkpoint, { changeType, modules, touchesComponent }) {
  return CHECKPOINTS[checkpoint].needs.filter((need) => {
    if (need.module && !modules.includes(need.module)) return false;
    if (!need.repairs || !REPAIRS.includes(changeType)) return true;
    return need.repairs === 'component' && touchesComponent;
  });
}

const checkNeed = (need, state) => CHECKS[need.check](need, state);

module.exports = {
  CHECKPOINTS, DESIGNED, EVIDENCE_COVERS, REPAIRS,
  checkNeed, checkpointOf, isOpenCritical, needsOf, neverWaivedBy, nodesForCheck, openCriticalFindings, typeOf,
};
