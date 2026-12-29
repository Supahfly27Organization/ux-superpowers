'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, limitErrors, loadFeature, loadProject, resolveProjectFile } = require('./artifacts.cjs');
const { loadConfig } = require('./config.cjs');
const { findImported } = require('./design-store.cjs');
const { listFiles } = require('./existing-tokens.cjs');
const { explainUncovered } = require('./gates.cjs');
const { BINARY_SNIFF_BYTES, isBinary } = require('./hash.cjs');
const { layout, toRel } = require('./paths.cjs');
const { bullets } = require('./support.cjs');
const { cleanText } = require('./text.cjs');

/** Every .cjs file here is a rule. */
const RULES = path.join(__dirname, 'lint');
const PLUGIN = path.join(__dirname, '..', '..');
/** Room for a design that was exported as one file, with its images in it. */
const MAX_TEXT_BYTES = 5 * 1024 * 1024;

const isError = ({ severity }) => severity === 'error';
const isText = (value) => typeof value === 'string' && cleanText(value) !== '';

// ---- What a rule gets

/** A file without text for the rules. `problem` says why when it should have some, to follow its name. */
const noText = (problem = null) => ({ text: null, problem });
const TOO_LARGE = `is too large, so no rule has checked it: split it, or bring it down to ${MAX_TEXT_BYTES / 1024 / 1024} MiB`;
const UTF16 = 'is in UTF-16, so no rule has checked it: save it as UTF-8';
const OUTSIDE = 'lies behind a link out of the project, so no rule has checked it: put the file itself into the project';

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

/**
 * True for the start of a text in UTF-16. Without a byte order mark, every second byte of a text in a Latin
 * script is zero and no other one is.
 */
function isUtf16(start) {
  if (['fffe', 'feff'].includes(start.subarray(0, 2).toString('hex'))) return true;
  const zeros = [0, 0];
  start.forEach((byte, i) => { if (byte === 0) zeros[i % 2] += 1; });
  return Math.min(...zeros) === 0 && Math.max(...zeros) > start.length / 4;
}

/** The text of a file as {text, problem}. The text is null for a binary file, for one with a problem and for a folder. */
function readPlainText(file) {
  const stat = fs.statSync(file);
  if (!stat.isFile()) return noText();
  const isTooLarge = stat.size > MAX_TEXT_BYTES;
  const buf = isTooLarge ? readStart(file) : fs.readFileSync(file);
  if (isUtf16(buf.subarray(0, BINARY_SNIFF_BYTES))) return noText(UTF16);
  if (isBinary(buf)) return noText();
  if (isTooLarge) return noText(TOO_LARGE);
  return { text: buf.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n'), problem: null };
}

/** A function that gives readPlainText for a project file. It reads each file once, so a run sees one version of it. */
function createReader(root) {
  const base = fs.realpathSync.native(root);
  const known = new Map();
  return (rel) => {
    try {
      const real = fs.realpathSync.native(resolveProjectFile(root, rel));
      // A link can lead out of the project.
      if (!resolveProjectFile(base, path.relative(base, real))) return noText(OUTSIDE);
      if (!known.has(real)) known.set(real, readPlainText(real));
      return known.get(real);
    } catch {
      return noText();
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

/**
 * The problems that one rule finds. A rule that fails is a problem itself, so that the others still run. After an edit only its
 * quick part runs, if it has one. A failure has no file, so the note after an edit would drop it: `onFailure` gets it then.
 */
function runRule(file, context, { isAfterEdit, onFailure }) {
  let name = path.basename(file, '.cjs');
  const report = (problem) => {
    if (isAfterEdit) onFailure?.(problem);
    return problem;
  };
  try {
    const { rule, check, afterEdit } = require(file);
    if (isAfterEdit && !afterEdit) return [];
    if (isText(rule)) name = rule;
    const found = isAfterEdit ? afterEdit(context) : check(context);
    if (!Array.isArray(found)) throw new Error('check must return a list of problems');
    return Array.from(found, (problem) => (explainUnusable(problem) ? report(toProblem(name, problem)) : toProblem(name, problem)));
  } catch (error) {
    return [report(failure(name, `The rule could not run: ${explainFailure(error, context.root)}`))];
  }
}

// ---- Lint

/** The files that a node lists, or the file of a document. */
const filesOf = ({ kind, file, data }) => (kind === 'DOC' ? [file] : data.files ?? []);

/** What is wrong with the files themselves. The rules see nothing of it, or not all. */
function fileProblems(root, { changeType, nodes, invalid, duplicates }, { configErrors, scope, read, broken }) {
  const error = (id, file, message) => ({ ...failure('files', message), id, file });
  const config = toRel(root, layout(root).config);
  const own = [...nodes.values()].filter((node) => node.scope === scope);
  const uncovered = own.flatMap((node) => {
    const message = explainUncovered(node, changeType);
    return message ? [error(node.id, node.file, message)] : [];
  });
  const unread = own.flatMap((node) => filesOf(node).flatMap((file) => {
    const { problem } = read(file);
    return problem ? [error(node.id, file, problem)] : [];
  }));
  return [
    ...limitErrors(configErrors).map((text) => error(null, config, text.replace(/^config\.json: /, ''))),
    ...invalid.map(({ file, message }) => error(null, file, message)),
    ...[...duplicates].map(([id, list]) => error(id, list[0].file,
      `is defined more than once, in ${list.map(({ file }) => file).join(' and ')}: keep one definition`)),
    ...uncovered,
    ...unread,
    ...broken.map(({ id, file, message }) => error(id, file, message)),
  ];
}

// ---- Designs that came back from outside

const LEAVE_IT = 'This file is an imported design, so change nothing in it: do that in the code, and ask the person about a value that no token has';

/** The files of prototypes that are an imported design, as {imported, broken}. In a run for the project there are none. */
function readImported(root, slug, nodes) {
  if (slug === PROJECT) return { imported: new Set(), broken: [] };
  const prototypes = [...nodes.values()].filter(({ kind, scope }) => kind === 'PROTO' && scope === 'feature');
  const files = [...new Set(prototypes.flatMap(filesOf))];
  const { imported, problems } = findImported(root, slug, files);
  const ownerOf = (file) => prototypes.find((node) => filesOf(node).includes(file)).id;
  return { imported, broken: problems.map((problem) => ({ id: ownerOf(problem.file), ...problem })) };
}

/**
 * A problem in a prototype that is just as it came back from outside is a note: a person signs what came, and nobody may change it.
 * This does not depend on the folder. A copy, or a file that was changed, is a prototype like any other.
 */
function easeImported(problem, { nodes, imported }) {
  if (!imported.has(problem.file) || nodes.get(problem.id)?.kind !== 'PROTO') return problem;
  return { ...problem, severity: 'note', message: `${problem.message}. ${LEAVE_IT}` };
}

/**
 * What is wrong in a feature, or in the shared files for "project", as
 * [{rule, id, file, line, message, severity: "error" | "note"}]. `id`, `file` and `line` can be null.
 * Problems of the files themselves have the rule "files".
 *
 * `isFile` is for the hook after an edit: a function that knows the edited file by its path. Because a person waits for it, each
 * rule then runs only its `afterEdit`, without `listFiles`, and components that do not list the file are left out. `onFailure`
 * gets the problem of each rule that fails in such a run.
 *
 * To add a rule, add a file to the folder `lint`. docs/lint-rules.md says what it gets and returns.
 */
function lint(root, slug, { folder = RULES, isFile = null, onFailure } = {}) {
  const loaded = slug === PROJECT ? loadProject(root) : loadFeature(root, slug);
  const isOther = ({ kind, data }) => kind === 'PCMP' && !(data.files ?? []).some(isFile);
  if (isFile) loaded.nodes = new Map([...loaded.nodes].filter(([, node]) => !isOther(node)));
  const { feature, changeType, nodes } = loaded;
  const { config, errors } = loadConfig(root);
  const read = createReader(root);
  let files;
  const context = {
    root, slug, changeType, feature, nodes, config,
    readText: (rel) => read(rel).text,
    ...(!isFile && { listFiles: () => { files ??= listFiles(root); return files; } }),
  };
  let names;
  try {
    names = fs.readdirSync(folder).filter((name) => name.endsWith('.cjs')).sort();
  } catch (error) {
    throw new Error(`the rules cannot be read (${error.code})`);
  }
  const { imported, broken } = readImported(root, slug, nodes);
  return [
    ...fileProblems(root, loaded, { configErrors: errors, scope: slug === PROJECT ? 'project' : 'feature', read, broken }),
    ...names.flatMap((name) => runRule(path.join(folder, name), context, { isAfterEdit: isFile !== null, onFailure })),
  ].map((problem) => easeImported(problem, { nodes, imported }));
}

/** One line about a problem. */
function describeProblem({ rule, id, file, line, message }) {
  const place = [id, file && `${file}${line ? `:${line}` : ''}`].filter(Boolean).map((text) => cleanText(text)).join(' in ');
  return `${cleanText(rule)}: ${place ? `${place}: ` : ''}${cleanText(message, 600)}`;
}

/**
 * Looks for errors now, and gives a function that describes them for whoever signs: the errors that these needs, which are shown as
 * well, do not say already, or why lint could not run. They stop nothing. An approval looks before it is recorded, because some errors
 * are only notes once something is signed.
 */
function findErrors(root, slug) {
  let [errors, failed] = [[], null];
  try {
    errors = lint(root, slug).filter(isError);
  } catch (error) {
    failed = `The check could not run: ${cleanText(error.message)}`;
  }
  return (needs) => {
    const isSaid = ({ id, file, message }) => needs.some((need) => need.id === (id ?? file) && need.message.endsWith(message));
    const lines = failed ? [failed] : limitErrors(errors.filter((problem) => !isSaid(problem)).map(describeProblem));
    return lines.length ? [`From "ux lint ${slug}", for information:`, ...bullets(lines)] : [];
  };
}

module.exports = { MAX_TEXT_BYTES, describeProblem, findErrors, isError, lint };
