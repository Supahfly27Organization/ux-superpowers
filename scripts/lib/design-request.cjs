'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { featureDir, loadFeature, resolveProjectFile } = require('./artifacts.cjs');
const { deriveFeature } = require('./derive.cjs');
const { cutDocuments, renderPrompt } = require('./design-prompt.cjs');
const { addNumbered, readRequest, readRevision, requestsDir, revisionNumbers, revisionsDir } = require('./design-store.cjs');
const { isSettled, openCriticalFindings, openOtherFindings } = require('./gates.cjs');
const { canonicalJson } = require('./hash.cjs');
const { toRel, uxCommand } = require('./paths.cjs');
const { STATES, explainStates, isObject, isOutOfScope, isReason } = require('./screen-states.cjs');
const { misuse, now, readFolder, refusal } = require('./support.cjs');
const { cleanText } = require('./text.cjs');
const { readWireframe } = require('./wireframe-text.cjs');

/** The windows that behavior.responsive speaks of. `first` is the height of what is seen without scrolling. */
const WINDOWS = [
  { name: 'narrow', pixels: 360, first: 740 }, { name: 'medium', pixels: 768, first: 1024 }, { name: 'wide', pixels: 1280, first: 800 },
];
/** What the designer needs to know before the screens. Research stays here: it can hold what single people said. */
const DOCUMENTS = ['personality', 'brief', 'blueprint'];
/** What a designer gets of each item. A field that is not here can hold anything, such as the name of a person from an interview. */
const FIELDS = {
  REQ: ['text', 'priority'], US: ['text', 'priority'], NAV: ['items', 'on', 'place', 'search'], FLOW: ['steps'],
  TOK: ['name', '$type', '$value', 'value', '$description', 'description', 'pairs'], CMP: ['variants', 'states', 'rules'],
};
/** The same for the objects in a list. */
const PARTS = { items: ['label', 'target', 'roles', 'group'], steps: ['id', 'kind', 'text', 'screen', 'next'], pairs: ['on', 'use'] };
const BEHAVIOR = ['focus', 'keyboard', 'feedback', 'undo', 'responsive'];
/** Fields that say nothing outside the project. Nobody has to hear that they stay there. */
const INTERNAL = ['id', 'kind', 'title', 'deps', 'notes', 'rationale', 'comment', 'files', 'outOfScope', 'places', 'exists', 'callers'];
/** A finding about these alone is about the code. */
const CODE_KINDS = ['AC', 'PCMP', 'API'];
const MAX_ATTACHMENT = 5 * 1024 * 1024;

const pick = (value, names) => (isObject(value) ? Object.fromEntries(Object.entries(value).filter(([name]) => names.includes(name))) : value);
function contentOf({ kind, data }) {
  const read = (name, value) => (PARTS[name] && Array.isArray(value) ? value.map((part) => pick(part, PARTS[name])) : value);
  const fields = Object.entries(pick(data, FIELDS[kind])).map(([name, value]) => [name, read(name, value)]);
  return { id: data.id, kind: data.kind, title: data.title, ...Object.fromEntries(fields) };
}
/** The fields of an item that the request does not carry, as "ID: names", or nothing. */
function describeUnsent({ id, kind, data }) {
  const names = Object.keys(data).filter((name) => FIELDS[kind] && !FIELDS[kind].includes(name) && !INTERNAL.includes(name));
  return names.length ? [`${id}: ${names.join(', ')}`] : [];
}

// ---- Artboards

const artboardName = (screen, state, width) => `${screen}--${state}--${width}`;

/** The artboards of a screen: every state that can happen, narrow and wide, and the usual one also in the medium window. */
function artboardsOf({ id, states, behavior }) {
  const isUsed = (width) => !isReason(behavior?.responsive?.[width]);
  const widthsFor = (state) => WINDOWS.map(({ name }) => name).filter((width) => isUsed(width) && (width !== 'medium' || state === 'default'));
  return STATES.filter((state) => !isReason(states[state]))
    .flatMap((state) => widthsFor(state).map((width) => ({ name: artboardName(id, state, width), screen: id, state, width })));
}

// ---- What the request holds

/** The bytes of a file of the project, or null. A link must not bring in a file from elsewhere. */
function readInside(root, rel) {
  try {
    const base = fs.realpathSync.native(root);
    const file = fs.realpathSync.native(resolveProjectFile(root, rel));
    if (!resolveProjectFile(base, path.relative(base, file)) || fs.statSync(file).size > MAX_ATTACHMENT) return null;
    return fs.readFileSync(file);
  } catch {
    return null;
  }
}

/** Where a file of the project is kept among the attachments: as in the folder of the feature, so that its links work. */
function attachmentName(root, slug, rel) {
  const own = `${toRel(root, featureDir(root, slug))}/`;
  const name = path.posix.normalize(rel);
  return `attachments/${name.startsWith(own) ? name.slice(own.length) : name}`;
}

function readScreen(root, slug, screen, { ofKind, attach }) {
  const mine = (kind) => ofKind(kind).filter(({ deps }) => deps.includes(screen.id));
  const { title, states, behavior } = screen.data;
  return {
    id: screen.id, title, states, ...(isObject(behavior) && { behavior: pick(behavior, BEHAVIOR) }),
    copy: mine('COPY').flatMap(({ data }) => Object.entries(data.strings).map(([key, string]) => ({ key, ...string }))),
    directions: mine('PROTO').flatMap(({ data }) => data.direction ?? []),
    wireframes: mine('WIRE').map(({ id, data }) => {
      const files = data.files.flatMap((rel) => attach(rel) ?? []);
      const pages = files.filter(({ name }) => /\.html?$/i.test(name));
      return { id, files: files.map(({ name }) => name), views: pages.flatMap(({ bytes }) => readWireframe(bytes.toString('utf8'))) };
    }),
  };
}

/** The IDs of the items that these depend on, directly or through others, and their own. */
function reachedFrom(nodes, ids) {
  const found = new Set(ids);
  // A Set gives also what is added while it is read.
  for (const id of found) for (const dep of nodes.get(id)?.deps ?? []) found.add(dep);
  return found;
}

/** The open findings that are about the design. */
function designFindings(root, slug) {
  const findings = readFolder(root, slug, 'findings').map(({ data }) => data);
  return [...openCriticalFindings(findings), ...openOtherFindings(findings)]
    .filter(({ nodes }) => !nodes.length || nodes.some((id) => !CODE_KINDS.includes(id.split('-')[0])))
    .map(({ id, severity, nodes, evidence, recommendation }) => ({ id, severity, nodes, evidence, recommendation }));
}

/** The screens that are asked for. Throws when they do not say enough to draw them. */
function requireScreens(slug, nodes) {
  const screens = [...nodes.values()].filter((node) => node.kind === 'SCR' && node.scope === 'feature' && !isOutOfScope(node, nodes));
  if (!screens.length) throw refusal(`${slug} has no screen in its scope yet, so there is nothing to ask for. The skill ux-blueprint writes the SCR nodes`);
  const problems = screens.flatMap(({ id, data }) => {
    const reason = explainStates(data.states);
    if (reason) return [`${id} ${reason}`];
    return artboardsOf(data).length ? [] : [`${id} has no state, or no window, in which it is seen`];
  });
  if (problems.length) throw refusal(`Nothing was written. ${cleanText(problems.join('. '), 1500)}`);
  return screens;
}

/** The request as the files stand now, the bytes of its attachments by name, and the fields that it does not carry. */
function buildRequest(root, slug) {
  const { feature, nodes, invalid, duplicates } = loadFeature(root, slug);
  const problems = [...invalid.map(({ file, message }) => `${file}: ${message}`), ...[...duplicates.keys()].map((id) => `${id} is defined more than once`)];
  if (problems.length) throw misuse(`Nothing was written. Repair this first: ${problems.join('; ')}`);
  const screens = requireScreens(slug, nodes);
  const all = [...nodes.values()];
  const ofKind = (kind) => all.filter((node) => node.kind === kind);
  const attachments = new Map();
  const attach = (rel) => {
    const bytes = readInside(root, rel);
    if (!bytes) return null;
    const name = attachmentName(root, slug, rel);
    attachments.set(name, bytes);
    return { name, bytes };
  };

  const isMine = ({ scope }) => scope === 'feature';
  const reached = reachedFrom(nodes, [...screens.map(({ id }) => id), ...ofKind('CMP').filter(isMine).map(({ id }) => id)]);
  const components = ofKind('CMP').filter(({ id }) => reached.has(id));
  const requirements = [...ofKind('REQ'), ...ofKind('US')].filter(isMine);
  const isLeftOut = ({ data }) => data.outOfScope === true;
  const documents = DOCUMENTS.flatMap((kind) => ofKind('DOC').filter(({ data }) => data.kind === kind)).flatMap((document) => {
    const bytes = readInside(root, document.file);
    const text = bytes?.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
    return bytes ? [{ id: document.id, kind: document.data.kind, path: document.file, text }] : [];
  });
  const read = screens.map((screen) => readScreen(root, slug, screen, { ofKind, attach }));
  const used = [
    ...screens, ...components, ...requirements, ...ofKind('TOK'), ...ofKind('NAV'), ...ofKind('FLOW'),
    ...['COPY', 'WIRE'].flatMap(ofKind).filter(({ deps }) => screens.some(({ id }) => deps.includes(id))),
    ...documents.map(({ id }) => nodes.get(id)),
  ];
  const request = {
    schema: 'ux/design-request@1', feature: slug, title: feature.title, at: now(), windows: WINDOWS, documents,
    requirements: requirements.filter((node) => !isLeftOut(node)).map(contentOf),
    outOfScope: requirements.filter(isLeftOut).map(({ data }) => data.title),
    screens: read, navigation: ofKind('NAV').map(contentOf), flows: ofKind('FLOW').map(contentOf),
    look: { tokens: ofKind('TOK').map(contentOf), components: components.map(contentOf) },
    artboards: read.flatMap(artboardsOf), findings: [],
    basis: Object.fromEntries(used.map(({ id, own }) => [id, own])),
  };
  return { request, attachments, unsent: used.flatMap(describeUnsent) };
}

// ---- Writing it

/** The request without what differs each time or belongs to a round of changes. */
const coreOf = ({ at, previous, findings, ...core }) => canonicalJson(core);

/** The revision that came back last, as {request, revision}, or null. */
function latestRevision(root, slug, number) {
  for (let request = number; request > 0; request -= 1) {
    const revision = revisionNumbers(root, slug, request).at(-1);
    if (revision) return { request, revision };
  }
  return null;
}

/**
 * Writes a new request, or finds that the latest one still says what the files say. Gives {number, dir, isNew, request,
 * attachments, isSigned, revisions, unsent, cut: the documents that do not fit on the page, previousFolder}.
 */
function requestDesign(root, slug) {
  const { request, attachments, unsent } = buildRequest(root, slug);
  const latest = readRequest(root, slug);
  const previous = latest && latestRevision(root, slug, latest.number);
  if (previous) request.findings = designFindings(root, slug);
  const { structure } = deriveFeature(root, slug).checkpoints;
  const folderOf = ({ request: number, revision }) => `${toRel(root, revisionsDir(root, slug, number))}/${revision}`;
  const result = (number, isNew, data) => ({
    unsent, cut: cutDocuments(data).map(({ path: file }) => file), previousFolder: data.previous ? `${folderOf(data.previous)}/files/` : null,
    number, isNew, request: data, dir: `${toRel(root, requestsDir(root, slug))}/${number}`, attachments: [...attachments.keys()].sort(),
    isSigned: !structure || isSettled(structure), revisions: revisionNumbers(root, slug, number),
  });
  const isAsked = ({ id }) => latest.data.findings.some((finding) => finding.id === id);
  if (latest && coreOf(latest.data) === coreOf(request) && request.findings.every(isAsked)) {
    return result(latest.number, false, latest.data);
  }
  if (previous) request.previous = previous;
  const changed = latest ? Object.keys(request.basis).filter((id) => latest.data.basis[id] !== request.basis[id]) : [];
  const previousFiles = previous
    ? readRevision(root, slug, previous.request, previous.revision).data.files.map((file) => ({ ...file, path: `${folderOf(previous)}/${file.path}` })) : [];
  const number = addNumbered(root, requestsDir(root, slug), (folder, next) => {
    fs.writeFileSync(path.join(folder, 'request.json'), `${JSON.stringify(request, null, 2)}\n`);
    fs.writeFileSync(path.join(folder, 'prompt.md'), renderPrompt(request, { number: next, changed, previousFiles }));
    for (const [name, bytes] of attachments) {
      const file = path.join(folder, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes);
    }
  });
  return result(number, true, request);
}

/** The items of a request that are not any more what they were when it was written. */
function changedSince(root, slug, { basis }) {
  const { nodes } = loadFeature(root, slug);
  return Object.keys(basis).filter((id) => nodes.get(id)?.own !== basis[id]);
}

module.exports = { WINDOWS, changedSince, requestDesign };
