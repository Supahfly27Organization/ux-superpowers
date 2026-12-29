'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, limitErrors, loadFeature, loadProject, resolveProjectFile } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { explainUncovered } = require('./gates.cjs');
const { BINARY_SNIFF_BYTES, isBinary } = require('./hash.cjs');
const { layout, toRel } = require('./paths.cjs');
const { cleanText } = require('./text.cjs');

/** Every .cjs file here is a rule. */
const RULES = path.join(__dirname, 'lint');
const PLUGIN = path.join(__dirname, '..', '..');
/** Room for a design that was exported as one file, with its images in it. */
const MAX_TEXT_BYTES = 5 * 1024 * 1024;

const isError = ({ severity }) => severity === 'error';
const isText = (value) => typeof value === 'string' && cleanText(value) !== '';

// ---- What a rule gets

const NO_TEXT = { text: null, isTooLarge: false };

/** The start of a file, as much as tells whether it is binary. */
function readStart(file) {
  const handle = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(BINARY_SNIFF_BYTES);
    return buf.subarray(0, fs.readSync(handle, buf));
  } finally {
    fs.closeSync(handle);
  }
}

/** The text of a file as {text, isTooLarge}. The text is null for a binary or too large file and for a folder. */
function readPlainText(file) {
  const stat = fs.statSync(file);
  if (!stat.isFile()) return NO_TEXT;
  if (stat.size > MAX_TEXT_BYTES) return { text: null, isTooLarge: !isBinary(readStart(file)) };
  const buf = fs.readFileSync(file);
  if (isBinary(buf)) return NO_TEXT;
  return { text: buf.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n'), isTooLarge: false };
}

/** A function that gives readPlainText for a project file. It reads each file once, so a run sees one version of it. */
function createReader(root) {
  const base = fs.realpathSync.native(root);
  const known = new Map();
  return (rel) => {
    try {
      const real = fs.realpathSync.native(resolveProjectFile(root, rel));
      // A link can lead out of the project.
      if (!resolveProjectFile(base, path.relative(base, real))) return NO_TEXT;
      if (!known.has(real)) known.set(real, readPlainText(real));
      return known.get(real);
    } catch {
      return NO_TEXT;
    }
  };
}

// ---- What a rule returns

/** Why an error was thrown, without the places of files on this computer. */
function explainFailure(error, root) {
  const text = typeof error === 'string' ? error : error?.message;
  if (typeof text !== 'string') return 'it gave no reason';
  // Further lines of an error hold more paths.
  let [reason] = text.split('\n');
  for (const file of [error.path, error.dest]) {
    if (typeof file !== 'string' || !path.isAbsolute(file)) continue;
    const rel = toRel(root, file);
    reason = reason.replaceAll(file, rel.startsWith('../') || path.isAbsolute(rel) ? path.basename(file) : rel);
  }
  for (const folder of [root, PLUGIN].flatMap((name) => [name, name.replaceAll(path.sep, '/')])) {
    reason = reason.replaceAll(folder + path.sep, '').replaceAll(`${folder}/`, '').replaceAll(folder, '.');
  }
  return reason;
}

const failure = (rule, message) => ({ rule, id: null, file: null, line: null, message, severity: 'error' });

/** What keeps a problem from being used, or null. */
function explainUnusable(problem) {
  if (problem === null || typeof problem !== 'object' || Array.isArray(problem)) return 'it is not an object';
  const { id, file, line, message, severity } = problem;
  if (!isText(message)) return 'message must be a text';
  if (!['error', 'note'].includes(severity)) return 'severity must be "error" or "note"';
  for (const [name, value] of Object.entries({ id, file })) {
    if (value !== null && !isText(value)) return `${name} must be a text or null`;
  }
  if ((line ?? null) === null) return null;
  if (!Number.isInteger(line) || line < 1) return 'line must be a whole number from 1, or null';
  return file === null ? 'a line needs a file' : null;
}

/** The problem with exactly the documented fields, or an error of the rule that gave something else. */
function toProblem(rule, problem) {
  const reason = explainUnusable(problem);
  if (reason) {
    const said = isText(problem?.message) ? `. It said: ${problem.message}` : '';
    return failure(rule, `The rule returned a problem that cannot be used: ${reason}${said}`);
  }
  const { id, file, line = null, message, severity } = problem;
  return { rule, id, file, line, message, severity };
}

/** The problems that one rule finds. A rule that fails is a problem itself, so that the others still run. */
function runRule(file, context, isAfterEdit) {
  let name = path.basename(file, '.cjs');
  try {
    const { rule, check, afterEdit = false } = require(file);
    if (isAfterEdit && !afterEdit) return [];
    if (isText(rule)) name = rule;
    const found = check(context);
    if (!Array.isArray(found)) throw new Error('check must return a list of problems');
    return Array.from(found, (problem) => toProblem(name, problem));
  } catch (error) {
    return [failure(name, `The rule could not run: ${explainFailure(error, context.root)}`)];
  }
}

// ---- Lint

/** The files that a node lists, or the file of a document. */
const filesOf = ({ kind, file, data }) => (kind === 'DOC' ? [file] : data.files ?? []);

/** What is wrong with the files themselves. The rules see nothing of it, or not all. */
function fileProblems(root, { changeType, nodes, invalid, duplicates }, { configErrors, scope, read }) {
  const error = (id, file, message) => ({ ...failure('files', message), id, file });
  const config = toRel(root, layout(root).config);
  const own = [...nodes.values()].filter((node) => node.scope === scope);
  const uncovered = own.flatMap((node) => {
    const message = explainUncovered(node, changeType);
    return message ? [error(node.id, node.file, message)] : [];
  });
  const tooLarge = own.flatMap((node) => filesOf(node).filter((file) => read(file).isTooLarge).map((file) => error(node.id, file,
    `is too large, so no rule has checked it: split it, or bring it down to ${MAX_TEXT_BYTES / 1024 / 1024} MiB`)));
  return [
    ...limitErrors(configErrors).map((text) => error(null, config, text.replace(/^config\.json: /, ''))),
    ...invalid.map(({ file, message }) => error(null, file, message)),
    ...[...duplicates].map(([id, list]) => error(id, list[0].file,
      `is defined more than once, in ${list.map(({ file }) => file).join(' and ')}: keep one definition`)),
    ...uncovered,
    ...tooLarge,
  ];
}

/**
 * What is wrong in a feature, or in the shared files for "project", as
 * [{rule, id, file, line, message, severity: "error" | "note"}]. `id`, `file` and `line` can be null.
 * Problems of the files themselves have the rule "files".
 *
 * `isFile` is for the hook after an edit: a function that knows the edited file by its path. Then only the rules with `afterEdit`
 * run, and components that do not list the file are left out, because a person waits for it.
 *
 * To add a rule, add a file to the folder `lint`. docs/lint-rules.md says what it gets and returns.
 */
function lint(root, slug, { folder = RULES, isFile = null } = {}) {
  const loaded = slug === PROJECT ? loadProject(root) : loadFeature(root, slug);
  const isOther = ({ kind, data }) => kind === 'PCMP' && !(data.files ?? []).some(isFile);
  if (isFile) loaded.nodes = new Map([...loaded.nodes].filter(([, node]) => !isOther(node)));
  const { feature, changeType, nodes } = loaded;
  const { config, errors } = loadConfig(root);
  const read = createReader(root);
  const context = { root, slug, changeType, feature, nodes, config, readText: (rel) => read(rel).text };
  let names;
  try {
    names = fs.readdirSync(folder).filter((name) => name.endsWith('.cjs')).sort();
  } catch (error) {
    throw new Error(`the rules cannot be read (${error.code})`);
  }
  return [
    ...fileProblems(root, loaded, { configErrors: errors, scope: slug === PROJECT ? 'project' : 'feature', read }),
    ...names.flatMap((name) => runRule(path.join(folder, name), context, isFile !== null)),
  ];
}

/** One line about a problem. */
function describeProblem({ rule, id, file, line, message }) {
  const place = [id, file && `${file}${line ? `:${line}` : ''}`].filter(Boolean).map((text) => cleanText(text)).join(' in ');
  return `${cleanText(rule)}: ${place ? `${place}: ` : ''}${cleanText(message, 600)}`;
}

module.exports = { MAX_TEXT_BYTES, describeProblem, isError, lint };
