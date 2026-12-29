'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { canonicalJson, hashFile, normalizeText, sha256 } = require('./hash.cjs');
const { cannotRead, explainPattern, findObstacle, isMissing, layout, toRel } = require('./paths.cjs');
const { validate } = require('./schema.cjs');
const featureSchema = require('../../schemas/feature.schema.json');
const nodesSchema = require('../../schemas/nodes.schema.json');

/** The name that stands for the project level wherever a feature name is expected. */
const PROJECT = 'project';
const PROJECT_FILES = ['tokens.json', 'components.json'];
const ARCHITECTURE_FILE = 'frontend-architecture.md';
/** The documents of the project, by file name. No file lists them, so their IDs are fixed. */
const PROJECT_DOCUMENTS = {
  [ARCHITECTURE_FILE]: { id: 'DOC-frontend-architecture-root', kind: 'architecture', deps: [] },
  'personality.md': { id: 'DOC-personality-root', kind: 'personality', deps: [] },
  // The page that shows every token and component. It loads no other file, so its hash is that of all that people see.
  'system.html': { id: 'DOC-system-root', kind: 'system', deps: [] },
};

const EDITORIAL = new Set(
  Object.entries(nodesSchema.properties.nodes.items.properties)
    .filter(([, rule]) => rule['x-ux-editorial'])
    .map(([name]) => name),
);

/** The kinds whose files are part of what is signed. The code that a PCMP lists is not. */
const KINDS_WITH_CONTENT = ['PROTO', 'WIRE'];

/** The files whose content is part of the node, besides the file that defines it. */
const contentFiles = ({ kind, data }) => (KINDS_WITH_CONTENT.includes(kind) ? data.files ?? [] : []);

const MAX_ERRORS = 20;

/** The first errors of a long list, and how many there are besides them. */
function limitErrors(errors) {
  if (errors.length <= MAX_ERRORS) return errors;
  return [...errors.slice(0, MAX_ERRORS), `and ${errors.length - MAX_ERRORS} more errors`];
}

/** The folder of a feature, or null when the name cannot be one. */
function featureDir(root, slug) {
  const valid = typeof slug === 'string' && /^[^/\\\0]+$/.test(slug) && !['.', '..', PROJECT].includes(slug);
  return valid ? path.join(layout(root).features, slug) : null;
}

/**
 * The names of all feature folders, as they are spelled on disk. Throws an error with `isUnreadable` and
 * `exitCode` when the folder is there and cannot be listed: "no features" would let everything pass.
 */
function featureSlugs(root) {
  const { features } = layout(root);
  let entries;
  try {
    entries = fs.readdirSync(features, { withFileTypes: true });
  } catch (error) {
    const obstacle = findObstacle([features]);
    if (isMissing(error) && !obstacle) return [];
    const [file, message] = [toRel(root, features), obstacle?.why ?? cannotRead(error)];
    throw Object.assign(new Error(`${file} ${message}, so nobody knows which features there are. A person has to repair it`),
      { exitCode: 2, isUnreadable: true, problem: { file, message } });
  }
  return entries.filter((entry) => entry.isDirectory() && featureDir(root, entry.name)).map((entry) => entry.name).sort();
}

/** True for an entry of `invalid` about a file or folder that is there and gives no access. */
const isLocked = ({ message }) => /^cannot be read \(/.test(message);

/** The absolute path of a file given relative to the root, or null when it is outside the root. */
function resolveProjectFile(root, rel) {
  const file = path.resolve(root, rel);
  const inside = path.relative(path.resolve(root), file);
  return path.isAbsolute(rel) || path.isAbsolute(inside) || inside.split(path.sep)[0] === '..' ? null : file;
}

/** The hash of a file given relative to the root. Null when it is outside the root or cannot be read. */
function hashProjectFile(root, rel) {
  try {
    return hashFile(resolveProjectFile(root, rel));
  } catch {
    return null;
  }
}

/** The hash of a node without its editorial fields. `hashOf` gives the hash of a file of a prototype or wireframe. */
function hashNode(item, hashOf) {
  const content = Object.fromEntries(Object.entries(item).filter(([name]) => !EDITORIAL.has(name)));
  if (KINDS_WITH_CONTENT.includes(item.kind)) content.files = (item.files ?? []).map((rel) => [rel, hashOf(rel)]);
  return sha256(normalizeText(canonicalJson(content)));
}

/**
 * The hash of what an artifact file says about a node: for a prototype or wireframe the names of its
 * files, not their content. Short, because every event in the log holds one for each node of its file.
 */
const hashDefinition = (item) => hashNode(item, (rel) => rel).slice(0, 16);

/** Collects nodes and whatever is wrong with the files they come from. */
function createStore(root) {
  const nodes = new Map();
  const duplicates = new Map();
  const invalid = [];

  function add(node) {
    const first = nodes.get(node.id);
    if (!first) nodes.set(node.id, node);
    else if (duplicates.has(node.id)) duplicates.get(node.id).push(node);
    else duplicates.set(node.id, [first, node]);
  }

  /**
   * The parsed file, or null after noting why not. `check` finds errors that the schema cannot. Error
   * texts leave out absolute paths.
   */
  function readJson(file, schema, { optional = false, check = () => [] } = {}) {
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (error) {
      const absent = error.code === 'ENOENT';
      const message = absent ? 'does not exist' : cannotRead(error);
      if (!(absent && optional)) invalid.push({ file: toRel(root, file), message });
      return null;
    }
    let errors;
    try {
      const data = JSON.parse(text.replace(/^\uFEFF/, ''));
      errors = validate(schema, data);
      if (!errors.length) errors = check(data);
      if (!errors.length) return data;
    } catch (error) {
      errors = [`is not valid JSON: ${error.message.replace(/\s+/g, ' ')}`];
    }
    for (const message of limitErrors(errors)) invalid.push({ file: toRel(root, file), message });
    return null;
  }

  const hashItem = (item, file) => hashNode(item, (rel) => {
    const hash = hashProjectFile(root, rel);
    if (!hash) invalid.push({ file, message: `${item.id}: cannot read ${rel} in this project` });
    return hash;
  });

  function addNodesFile(absPath, scope, options) {
    const items = readJson(absPath, nodesSchema, options)?.nodes ?? [];
    const file = toRel(root, absPath);
    try {
      const loaded = items.map((data) => {
        return { id: data.id, kind: data.kind, scope, file, own: hashItem(data, file), deps: data.deps, data };
      });
      loaded.forEach(add);
    } catch (error) {
      // Values nested so deeply that they cannot be written as JSON.
      invalid.push({ file, message: `cannot be hashed: ${error.message}` });
    }
  }

  function addDocument(data, scope) {
    const own = hashProjectFile(root, data.path);
    if (own) add({ id: data.id, kind: 'DOC', scope, file: data.path, own, deps: data.deps, data });
    else invalid.push({ file: data.path, message: `${data.id}: cannot be read; the path is relative to the project root` });
  }

  return { nodes, duplicates, invalid, readJson, addNodesFile, addDocument };
}

function addProject(root, store) {
  const dir = layout(root).project;
  for (const name of PROJECT_FILES) store.addNodesFile(path.join(dir, name), 'project', { optional: true });
  for (const [name, document] of Object.entries(PROJECT_DOCUMENTS)) {
    const file = path.join(dir, name);
    if (fs.existsSync(file)) store.addDocument({ ...document, path: toRel(root, file) }, 'project');
  }
}

const findPatternErrors = ({ sources }) => sources.flatMap((glob, i) => {
  const problem = explainPattern(glob, 'sources');
  return problem ? [`/sources/${i}: ${problem}`] : [];
});

/** The names of the artifact files in a feature folder. Notes in `invalid` when it cannot be listed. */
function artifactNames(root, dir, invalid) {
  try {
    return fs.readdirSync(dir).sort().filter((name) => name.endsWith('.json') && !name.startsWith('.'));
  } catch (error) {
    // For a missing folder, feature.json is reported as missing.
    if (!isMissing(error)) invalid.push({ file: toRel(root, dir), message: cannotRead(error) });
    return [];
  }
}

/** The files that loadProject or loadFeature reads for an owner. Any other JSON file is only content that a node can list. */
function artifactFiles(root, owner) {
  if (owner === PROJECT) return PROJECT_FILES.map((name) => path.join(layout(root).project, name)).filter((file) => fs.existsSync(file));
  const dir = featureDir(root, owner);
  // loadFeature reports a folder that cannot be listed.
  return artifactNames(root, dir, []).map((name) => path.join(dir, name));
}

/** The type of work when feature.json cannot be read. */
const UNKNOWN_TYPE = 'unknown';

/** The nodes of the project level alone, in the form of loadFeature. */
function loadProject(root) {
  const store = createStore(root);
  addProject(root, store);
  const { nodes, invalid, duplicates } = store;
  return { feature: null, changeType: PROJECT, nodes, invalid, duplicates };
}

/**
 * The nodes of a feature and, unless told otherwise, of the project. `feature` is null when
 * feature.json cannot be used, and `changeType` is then "unknown". `duplicates` maps an ID that is
 * defined more than once to all its nodes; `nodes` has the first of them.
 */
function loadFeature(root, slug, { withProject = true } = {}) {
  const store = createStore(root);
  if (withProject) addProject(root, store);
  const { nodes, invalid, duplicates } = store;
  const dir = featureDir(root, slug);
  if (!dir) {
    invalid.push({ file: toRel(root, layout(root).features), message: `${JSON.stringify(slug)} is not a feature name` });
    return { feature: null, changeType: UNKNOWN_TYPE, nodes, invalid, duplicates };
  }
  const feature = store.readJson(path.join(dir, 'feature.json'), featureSchema, { check: findPatternErrors });
  if (feature && feature.slug !== slug) {
    const file = toRel(root, path.join(dir, 'feature.json'));
    invalid.push({ file, message: `the slug is "${feature.slug}", but the folder is called "${slug}"` });
  }
  for (const document of feature?.documents ?? []) store.addDocument(document, 'feature');
  for (const name of artifactNames(root, dir, invalid)) {
    if (name !== 'feature.json') store.addNodesFile(path.join(dir, name), 'feature');
  }
  return { feature, changeType: feature?.changeType ?? UNKNOWN_TYPE, nodes, invalid, duplicates };
}

module.exports = {
  PROJECT, UNKNOWN_TYPE, ARCHITECTURE_FILE, KINDS_WITH_CONTENT, artifactFiles, contentFiles, featureDir, featureSlugs, hashDefinition,
  hashNode, hashProjectFile, isLocked, limitErrors, loadFeature, loadProject, resolveProjectFile,
};
