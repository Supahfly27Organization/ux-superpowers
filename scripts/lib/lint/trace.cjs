'use strict';

// The chain from a requirement to its test: requirement, story or flow, screen, component, criterion, code, test. Most of its gaps
// are named elsewhere, and this rule leaves them there:
// - `ux status`: a requirement that nothing depends on, a screen without any component, a feature without a component in the code, a
//   component without files, an ID that does not exist.
// - `ux evidence`: a file that is gone, a criterion without a passed test.
// Here are the links that both take for granted, because something else on the same screen has them.

const { featureSlugs, loadFeature } = require('../artifacts.cjs');
const { deriveFeature } = require('../derive.cjs');
const { DESIGNED, checkRule } = require('../gates.cjs');
const { matchGlob } = require('../paths.cjs');
const { isObject, isOutOfScope, isText } = require('../screen-states.cjs');
const { readCode } = require('../test-code.cjs');
const { lineFinder } = require('../text.cjs');

const MAX_NAMES = 4;
const TEST_FILE = /\.(?:test|spec|cy)\.[cm]?[jt]sx?$|(?:^|\/)__tests__\/.*\.[cm]?[jt]sx?$/i;
const TAG = /@(AC-[a-z0-9-]+-[a-z2-7]{4})(?![\w-])/g;

const listNames = (nodes) => nodes.slice(0, MAX_NAMES).map(({ id }) => id).join(', ')
  + (nodes.length > MAX_NAMES ? ` and ${nodes.length - MAX_NAMES} more` : '');
const problem = (severity, { id, file }, message) => ({ id, file, message, severity });

// ---- The nodes of a feature

/** What the rule asks about the nodes. `own` are those of the feature; `nodes` has the ones of the project too. */
function createChain({ slug, nodes, config, readText }) {
  const all = [...nodes.values()];
  const own = all.filter(({ scope }) => scope === 'feature');
  const dependents = new Map(all.map(({ id }) => [id, []]));
  for (const node of all) for (const id of new Set(node.deps)) dependents.get(id)?.push(node.id);
  const state = { nodes, dependents: (id) => dependents.get(id) ?? [], dependencies: (id) => nodes.get(id)?.deps ?? [] };

  /** The nodes that `next` leads to, over nodes of these kinds. The start is not among them. */
  const reach = (start, kinds, next) => {
    const found = new Set();
    const through = new Set([start.id]);
    for (const id of through) {
      for (const node of next(id).map((other) => nodes.get(other)).filter(Boolean)) {
        found.add(node);
        if (kinds.includes(node.kind)) through.add(node.id);
      }
    }
    return [...found].filter((node) => node !== start);
  };
  return {
    nodes, slug, config, readText,
    ofKind: (...kinds) => own.filter(({ kind }) => kinds.includes(kind)),
    up: (node, ...kinds) => reach(node, kinds, state.dependencies),
    down: (node, ...kinds) => reach(node, kinds, state.dependents),
    /** An ID that does not exist is a problem of the status. What was meant is not known, so nothing else is said about the node. */
    isUnclear: (node) => node.deps.some((id) => !nodes.has(id)),
    /** The IDs that a rule of the checkpoints names already. */
    named: (check, by) => new Set(checkRule({ check, by }, state).needs.map(({ id }) => id)),
  };
}

const isKind = (...kinds) => ({ kind }) => kinds.includes(kind);
const isStoryDocument = ({ kind, data }) => kind === 'DOC' && data.kind === 'requirements';
const isDropped = ({ data }) => data.outOfScope === true;

/**
 * One gap has two ends: a node that names nothing, and one that nothing names. Together they are one problem for each node of the
 * first sort, which says what the other end can be. Without a node of the first sort, those of the second are the problems.
 */
function pair({ orphans, loose, isUnclear }, explainOrphan, explainLoose) {
  if (orphans.length) return orphans.filter((node) => !isUnclear(node)).map((node) => explainOrphan(node, loose));
  return loose.map(explainLoose);
}

// ---- Requirement, story or flow, screen

function checkScreens(chain) {
  const { ofKind, up, down, isUnclear, named, nodes } = chain;
  if (!ofKind('REQ').length) return []; // The status asks for the first one.
  const planned = ofKind('US', 'FLOW', 'SCR').filter((node) => !isDropped(node));
  const screens = planned.filter(isKind('SCR'));
  const isAbove = { US: isKind('REQ'), FLOW: isKind('US', 'REQ'), SCR: isKind('FLOW', 'US', 'REQ') };
  const orphans = planned.filter((node) => !node.deps.map((id) => nodes.get(id)).some((dep) => dep && (isAbove[node.kind](dep) || isStoryDocument(dep))));

  const hasStep = ({ data }) => Array.isArray(data.steps) && data.steps.some((step) => isObject(step) && nodes.get(step.screen)?.kind === 'SCR');
  const isWanted = (node) => up(node, 'US', 'FLOW').some((above) => above.kind === 'REQ' && !isDropped(above));
  // Before the first screen, nothing is missing yet.
  const loose = !screens.length || planned.some(isUnclear) ? []
    : planned.filter((node) => node.kind !== 'SCR' && isWanted(node) && !hasStep(node) && !down(node).some(isKind('US', 'FLOW', 'SCR')));

  // The status names these too, but not the node that lost its link to them. Before the first flow or screen, nothing reaches any.
  const lost = named('requirementsReached', ['SCR', 'FLOW']);
  const unreached = planned.some(isKind('FLOW', 'SCR')) ? ofKind('REQ').filter(({ id }) => lost.has(id)) : [];
  if (!orphans.length && lost.size) return [];

  const wanted = { US: 'its requirement (REQ)', FLOW: 'its story (US) or requirement (REQ)', SCR: 'its flow (FLOW), story (US) or requirement (REQ)' };
  return pair({ orphans, loose, isUnclear }, (node, others) => problem('error', node,
    `serves no requirement: add the ID of ${wanted[node.kind]} to "deps"${others.length ? `. No screen takes up ${listNames(others)}` : ''}`
    + `${unreached.length ? `. No screen or flow reaches ${listNames(unreached)}` : ''}`),
  (node) => problem('note', node, `is taken up by no screen (SCR): ${node.kind === 'FLOW' ? 'name the screen in "screen" of its steps, or add this ID to the "deps" of the screen'
    : 'add this ID to the "deps" of its flow or screen'}. If all of it happens on no screen, leave it`));
}

// ---- Screen, component, code

/** Another ID, or the end of a sentence. What stands behind it is not about the component any more. */
const NEXT_TOPIC = /[.!?]\s|\b[A-Z]{2,5}-[a-z]/;
/** Whether one word is a file in a folder, a package with a scope, or a package by its folder. */
const isPlace = (word) => /^(?:@[\w.-]+|node_modules)\/[\w@]/.test(word)
  || (!word.startsWith('//') && word.includes('/') && /\.[a-z]/i.test(word.slice(word.lastIndexOf('/'))));

/**
 * Whether a text has the name of a component and then, in the same line, the place where the code has it: "CMP-button: src/ui/Button.tsx".
 * It is read word by word. One pattern for all of it takes minutes on a long line, such as one with a picture as text.
 */
function isNamedWithPlace(id, text) {
  const end = id.lastIndexOf('-');
  const name = new RegExp(`(?<![\\w-])${id.slice(0, end)}(?:${id.slice(end)})?(?![\\w-])`, 'g');
  return text.split('\n').some((line) => [...line.matchAll(name)].some((found) => {
    const rest = line.slice(found.index + found[0].length);
    const stop = rest.search(NEXT_TOPIC);
    return (stop < 0 ? rest : rest.slice(0, stop)).split(/[\s"'`,;:()[\]{}<>]/).some(isPlace);
  }));
}

/** Whether the handoff names a component with the place where the code has it already, in a line of its notes or a field of a PCMP. */
function isNamedAsExisting({ id, data }, { ofKind, readText, slug }) {
  if (isText(data.exists)) return true;
  const fields = ofKind('PCMP').flatMap(({ data: { deps, ...rest } }) => Object.values(rest))
    .map((value) => (typeof value === 'string' ? value : JSON.stringify(value)));
  return [...fields, readText(`docs/ux-superpowers/features/${slug}/handoff-notes.md`) ?? ''].some((text) => isNamedWithPlace(id, text));
}

function checkComponents(chain) {
  const { ofKind, up, down, isUnclear, named, nodes, config } = chain;
  const components = ofKind('CMP');
  /** The screens of a component, and those of what it is a part of. Over a shared component it would be all screens. */
  const screensOf = (node) => {
    const family = new Set([node]);
    for (const one of family) {
      for (const other of [...up(one), ...down(one)]) if (other.kind === 'CMP' && other.scope === 'feature') family.add(other);
    }
    return { isUnclear: [...family].some(isUnclear), screens: [...family].flatMap((one) => [...up(one), ...down(one)]).filter(isKind('SCR')) };
  };
  const places = new Map(components.map((node) => [node, screensOf(node)]));
  const homeless = components.filter((node) => !places.get(node).screens.length);
  const found = named('screensHaveComponents').size ? [] : homeless.filter((node) => !places.get(node).isUnclear).map((node) => {
    const screens = ofKind('SCR');
    return problem('error', node, `appears on no screen: add the ID of its screen (SCR) to "deps"${screens.length ? `. The feature has ${listNames(screens)}` : ''}`);
  });

  const code = [...nodes.values()].filter(isKind('PCMP'));
  const ownCode = ofKind('PCMP');
  if (!ownCode.length) return found; // The status asks for the first one.
  const built = new Set(code.flatMap((node) => up(node, 'PCMP', 'CMP')));
  const isSeen = (node) => places.get(node).screens.some((screen) => !isOutOfScope(screen, nodes));
  const loose = !config.modules.includes('frontend') || ownCode.some(isUnclear) ? []
    : components.filter((node) => isSeen(node) && !built.has(node) && !isNamedAsExisting(node, chain));
  // Code can also be there for the server or for a token. Then it names that.
  const orphans = !config.modules.includes('ux') ? []
    : ownCode.filter((node) => !isUnclear(node) && up(node, 'PCMP').every(isKind('PCMP')));

  const [first] = orphans;
  return [...found, ...(loose.length ? loose.map((node) => problem('error', node, 'is designed, and no component in the code (PCMP) builds it: add this ID to the '
    + `"deps" of the one that does. The ID of its screen is not enough${first ? `. ${listNames(orphans)} ${orphans.length > 1 ? 'name' : 'names'} no design` : ''}. `
    + `If the code has it already, name it with its file in handoff-notes.md, such as "${node.id.slice(0, node.id.lastIndexOf('-'))}: src/ui/…". A package is named as @scope/name or node_modules/name`))
    : orphans.map((node) => problem('error', node, 'names nothing that it is for: add the ID of the component (CMP) that it builds, or of its request (API), to "deps"')))];
}

// ---- Requirement, screen, criterion

function checkCriteria(chain) {
  const { ofKind, up, isUnclear, named, nodes } = chain;
  const criteria = ofKind('AC');
  if (!criteria.length) return []; // The status asks for the first one.
  const above = new Map(criteria.map((node) => [node, up(node, 'US', 'FLOW').filter(isKind('REQ'))]));
  const proven = new Set([...above.values()].flat());
  const lost = named('requirementsReached', ['AC']);
  // The status is content when the criterion of another requirement is about the same screen.
  const unproven = criteria.some(isUnclear) ? [] : ofKind('REQ').filter((node) => !isDropped(node) && !proven.has(node));
  const byRequirement = pair({
    orphans: lost.size || !ofKind('REQ').length ? [] : criteria.filter((node) => !above.get(node).length),
    loose: unproven.filter(({ id }) => !lost.has(id)),
    isUnclear,
  }, (node, others) => problem('error', node, 'does not say which requirement it proves: add the ID of the requirement (REQ) to "deps"'
    + `${others.length ? `. No criterion names ${listNames(others)}` : ''}`),
  (node) => problem('error', node, 'has no criterion of its own: write one (AC) with this ID in "deps", or mark the requirement "outOfScope": true. '
    + 'One of another requirement on the same screen does not prove it'));

  const screensOf = (node) => up(node, 'CMP', 'COPY', 'PROTO', 'PCMP').filter(isKind('SCR'));
  const seen = new Set(criteria.flatMap(screensOf));
  const serves = (screen) => up(screen, 'US', 'FLOW').filter(isKind('REQ'));
  const unseen = ofKind('SCR').filter((node) => !isOutOfScope(node, nodes) && !seen.has(node)
    // With the criterion that is missing, the screen gets one too.
    && !serves(node).some((one) => unproven.includes(one)));
  const byScreen = pair({
    orphans: ofKind('SCR').length ? criteria.filter((node) => !screensOf(node).length) : [], loose: criteria.some(isUnclear) ? [] : unseen, isUnclear,
  }, (node, others) => problem('note', node, 'does not say on which screen it is tested: add the ID of the screen (SCR) to "deps"'
    + `${others.length ? `. No criterion names ${listNames(others)}` : ''}`),
  (node) => problem('note', node, 'has no criterion, so no test has to open it: write one (AC) with this ID in "deps", if a person can lose something there or be stuck'));
  return [...byRequirement, ...byScreen];
}

// ---- Criterion, test

/** The IDs of the criteria of all features, or null when a feature cannot be read. */
function allCriteria(root) {
  const loaded = featureSlugs(root).map((slug) => loadFeature(root, slug, { withProject: false }));
  if (loaded.some(({ invalid }) => invalid.length)) return null;
  return new Set(loaded.flatMap(({ nodes }) => [...nodes.keys()]));
}

/**
 * Tests that prove a criterion which is not there any more. Only files that belong to the feature count: they have the tag of one
 * of its criteria, or its sources name them.
 */
function checkTests({ root, nodes, feature, readText, listFiles }) {
  const isOwn = (id) => nodes.get(id)?.scope === 'feature';
  const sources = feature?.sources ?? [];
  let known;
  const found = [];
  for (const { file, reason } of listFiles()) {
    if (reason || !TEST_FILE.test(file)) continue;
    const text = readText(file) ?? '';
    const tags = [...text.matchAll(TAG)];
    const lost = tags.filter(([, id]) => !nodes.has(id));
    if (!lost.length || !(tags.some(([, id]) => isOwn(id)) || sources.some((glob) => matchGlob(file, glob)))) continue;
    if (known === undefined) known = allCriteria(root);
    if (known === null) return [];
    // A comment may tell what was there before.
    const inCode = new Set([...readCode(text).code.matchAll(TAG)].map(([, id]) => id));
    const lineOf = lineFinder(text);
    const seen = new Set();
    for (const { 1: id, index } of lost) {
      if (known.has(id) || !inCode.has(id) || seen.has(id)) continue;
      seen.add(id);
      found.push({
        id: null, file, line: lineOf(index), severity: 'error',
        message: `has a test with the tag @${id}, and no feature has this criterion: give the test the tag of the criterion that it proves, or remove the tag`,
      });
    }
  }
  return found;
}

// ---- A handoff that is signed already

/** What is left to do when the signatures of the handoff itself still hold: only something before it is open. */
const WAITING = ['blocked', 'held'];

/**
 * Closing a gap in the nodes would end the signature of the handoff. While that holds, a gap is a note. As soon as somebody has to sign
 * again for another reason, it is an error, because then it costs no more to close it.
 */
function easeSigned(found, { root, slug }) {
  if (!found.some(({ severity }) => severity === 'error')) return found;
  const { status, needs } = deriveFeature(root, slug).checkpoints.handoff;
  if (status !== 'waived' && !needs.every(({ kind }) => WAITING.includes(kind))) return found;
  return found.map((one) => (one.severity === 'note' ? one
    : { ...one, severity: 'note', message: `${one.message}. The handoff is signed like this, so close the gap when it changes next` }));
}

/**
 * Each part of a feature names what it is for, from the test back to the requirement. A link is only missing when its step has begun:
 * the first node of the next kind is there. Work that signs no design has only the last link.
 */
function check(context) {
  if (context.slug === 'project') return [];
  const tests = checkTests(context);
  if (![...DESIGNED, 'unknown'].includes(context.changeType)) return tests;
  const chain = createChain(context);
  return [...easeSigned([...checkScreens(chain), ...checkComponents(chain), ...checkCriteria(chain)], context), ...tests];
}

module.exports = { rule: 'trace', check, isNamedWithPlace };
