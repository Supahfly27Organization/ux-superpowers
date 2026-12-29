'use strict';

const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { featureDir, hashProjectFile, resolveProjectFile } = require('./artifacts.cjs');
const { explainName, quoteName } = require('./design-names.cjs');
const { ensureLocal } = require('./events.cjs');
const { layout, realPath, toRel } = require('./paths.cjs');
const { rename, writeWhole } = require('./records.cjs');
const { validate } = require('./schema.cjs');
const { misuse, now } = require('./support.cjs');
const correctionSchema = require('../../schemas/design-correction.schema.json');
const requestSchema = require('../../schemas/design-request.schema.json');
const revisionSchema = require('../../schemas/design-revision.schema.json');

// Where requests for a design and what comes back are kept: design-requests/<n>/revisions/<n> in the folder of the feature. Both
// are written once, as a whole folder, and never changed. Only a correction can be added to a revision.

const DAY_MS = 86_400_000;
const UNFINISHED_NAME = /^[0-9a-f]{12}$/;
const isNumber = (name) => /^[1-9]\d{0,5}$/.test(name);

const requestsDir = (root, slug) => path.join(featureDir(root, slug), 'design-requests');
const requestDir = (root, slug, number) => path.join(requestsDir(root, slug), String(number));
const revisionsDir = (root, slug, request) => path.join(requestDir(root, slug, request), 'revisions');

/** The numbers of the folders in a folder, from 1 upwards. */
function numbersIn(dir) {
  try {
    return fs.readdirSync(dir).filter(isNumber).map(Number).sort((a, b) => a - b);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw misuse(`${path.basename(dir)}/ cannot be read (${error.code})`);
  }
}

/** A link in the way could lead out of the project. */
function assertInside(root, dir) {
  const base = realPath(path.resolve(root));
  if (!resolveProjectFile(base, path.relative(base, realPath(dir)))) {
    throw misuse(`${toRel(root, dir)} leads out of the project through a link. Nothing was read or stored`);
  }
}

/** Removes what a program that was stopped has left. A younger folder may belong to one that is still at work. */
function removeUnfinished(dir) {
  for (const name of fs.readdirSync(dir).filter((one) => UNFINISHED_NAME.test(one))) {
    const folder = path.join(dir, name);
    try {
      if (Date.now() - fs.lstatSync(folder).mtimeMs > DAY_MS) fs.rmSync(folder, { recursive: true, force: true });
    } catch {
      // It does no harm there.
    }
  }
}

/**
 * Adds a folder with the next number to `dir` and returns the number. `fill(folder, number)` writes its files elsewhere first, so
 * that a program that is stopped in the middle leaves no half folder in the project. It is called again if the number was taken in the
 * meantime, and can return the number of a folder that makes this one needless.
 */
function addNumbered(root, dir, fill) {
  assertInside(root, dir);
  ensureLocal(root);
  const unfinished = path.join(layout(root).local, 'unfinished');
  fs.mkdirSync(unfinished, { recursive: true });
  removeUnfinished(unfinished);
  const folder = path.join(unfinished, randomBytes(6).toString('hex'));
  fs.mkdirSync(folder);
  try {
    fs.mkdirSync(dir, { recursive: true });
    for (;;) {
      const number = (numbersIn(dir).at(-1) ?? 0) + 1;
      const instead = fill(folder, number);
      if (instead) return instead;
      const place = path.join(dir, String(number));
      try {
        rename(folder, place);
        return number;
      } catch (error) {
        // Otherwise somebody else took this number in the meantime.
        if (!fs.existsSync(place)) throw error;
      }
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const GONE = 'It is gone, or git ignored it when it was committed';

function readJson(root, file, schema) {
  const name = toRel(root, file);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw misuse(`${name} cannot be read (${error.code ?? error.message.replace(/\s+/g, ' ')}). ${error.code === 'ENOENT' ? GONE : 'Restore it with git'}`);
  }
  const errors = validate(schema, data);
  if (errors.length) throw misuse(`${name} cannot be used: ${errors.slice(0, 5).join('; ')}. Restore it with git`);
  return data;
}

/** The request with this number, or the latest one, as {number, data}. Null when there is none. */
function readRequest(root, slug, number = numbersIn(requestsDir(root, slug)).at(-1)) {
  if (number === undefined || !numbersIn(requestsDir(root, slug)).includes(number)) return null;
  const dir = requestDir(root, slug, number);
  assertInside(root, dir);
  return { number, data: readJson(root, path.join(dir, 'request.json'), requestSchema) };
}

/** The numbers of the revisions of a request. */
const revisionNumbers = (root, slug, request) => numbersIn(revisionsDir(root, slug, request));

// ---- Fidelity

/** From the best to the one that proves least. */
const FIDELITIES = ['source', 'html', 'image'];
/** What nobody can check in a picture. */
const CHECKS = ['tokens', 'semantics', 'interaction'];

/**
 * The artboards with the fidelity that `change` gives them, also those that the designer added. Those that are a picture get `open`, the
 * checks that nobody can do on them.
 */
function withFidelity(artboards, change) {
  const [matched, duplicate, unknown] = [artboards.matched, artboards.duplicate, artboards.unknown].map((list) => list.map((one) => {
    if (!one.fidelity) return one;
    const fidelity = change(one.fidelity);
    return { ...one, fidelity, ...(fidelity === 'image' && { open: CHECKS }) };
  }));
  return { ...artboards, matched, duplicate, unknown };
}

/** A revision that proves no more than `fidelity`. */
function lowerFidelity(data, fidelity) {
  const lower = (one) => (FIDELITIES.indexOf(fidelity) > FIDELITIES.indexOf(one) ? fidelity : one);
  return { ...data, fidelity: lower(data.fidelity), artboards: withFidelity(data.artboards, lower) };
}

const correctionFile = (root, slug, request, number, fidelity) =>
  path.join(revisionsDir(root, slug, request), String(number), 'corrections', `${fidelity}.json`);

/** Records that the files of a revision prove less than was said of them. It is one file for each fidelity, and nothing raises it again. */
function correctRevision(root, slug, request, number, fidelity) {
  const file = correctionFile(root, slug, request, number, fidelity);
  assertInside(root, path.dirname(file));
  if (fs.existsSync(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeWhole(file, `${JSON.stringify({ schema: 'ux/design-correction@1', at: now(), fidelity }, null, 2)}\n`);
}

/** The lowest fidelity that a correction gives to a revision, or null. */
function readCorrection(root, slug, request, number) {
  const files = FIDELITIES.toReversed().map((fidelity) => correctionFile(root, slug, request, number, fidelity));
  const file = files.find((one) => fs.existsSync(one));
  return file ? readJson(root, file, correctionSchema).fidelity : null;
}

/**
 * A stored revision as {data, paths, problems}. `paths` are its files from the root of the project, as a PROTO node lists them,
 * and `problems` says which of them are not any more what came back. `unchanged` are the paths of the others. A correction is part of
 * the data, and `corrected` is its fidelity, or null.
 */
function readRevision(root, slug, request, number) {
  const dir = path.join(revisionsDir(root, slug, request), String(number));
  assertInside(root, dir);
  const written = readJson(root, path.join(dir, 'revision.json'), revisionSchema);
  const corrected = readCorrection(root, slug, request, number);
  const data = corrected ? lowerFidelity(written, corrected) : written;
  const problems = [];
  const paths = [];
  const unchanged = [];
  for (const { path: name, sha256 } of data.files) {
    const reason = explainName(name);
    const rel = `${toRel(root, dir)}/${name}`;
    const found = reason ? null : hashProjectFile(root, rel);
    if (reason) problems.push(reason);
    else if (!found) problems.push(`${quoteName(rel, 400)} cannot be read. ${GONE}`);
    else if (found !== sha256) problems.push(`${quoteName(rel, 400)} was changed after it was stored. Restore it with git`);
    else unchanged.push(rel);
    if (!reason) paths.push(rel);
  }
  return { data, paths, problems, unchanged, corrected };
}

/** The path of a stored file from the folder of the requests, with the numbers of its request and its revision. */
const IN_REVISION = /^([1-9]\d{0,5})\/revisions\/([1-9]\d{0,5})\/files\//;

/** The revision whose folder `files` this place is, or that it lies in, as {request, number, isWhole}. Null for any other place. */
function revisionAt(root, slug, place) {
  const rel = path.relative(realPath(requestsDir(root, slug)), realPath(place)).split(path.sep).join('/');
  const [whole, request, number] = IN_REVISION.exec(`${rel}/`) ?? [];
  return request === undefined ? null : { request: Number(request), number: Number(number), isWhole: whole === `${rel}/` };
}

/**
 * Which of these project files are an imported design, just as it came back, as {imported, problems}. `imported` is a Set of them, and
 * `problems` says as [{file, message}] why others in the folder of a revision do not count. A file that is gone is not among them.
 */
function findImported(root, slug, files) {
  const base = `${toRel(root, requestsDir(root, slug))}/`;
  const placeOf = (file) => (file.startsWith(base) ? IN_REVISION.exec(file.slice(base.length)) : null);
  const inRevisions = files.filter(placeOf).map((file) => ({ file, place: placeOf(file)[0] }));
  const imported = new Set();
  const problems = [];
  for (const [place, group] of Map.groupBy(inRevisions, (one) => one.place)) {
    const [request, number] = place.match(/\d+/g).map(Number);
    try {
      const { paths, unchanged } = readRevision(root, slug, request, number);
      for (const { file } of group) {
        if (unchanged.includes(file)) imported.add(file);
        else if (paths.includes(file) && hashProjectFile(root, file)) {
          problems.push({ file, message: 'was changed after it was stored. Restore it with git, or copy it to prototype/ and change it there' });
        }
      }
    } catch (error) {
      problems.push({ file: group[0].file, message: `belongs to a revision that does not count: ${error.message}` });
    }
  }
  return { imported, problems };
}

module.exports = {
  CHECKS, FIDELITIES, addNumbered, correctRevision, findImported, lowerFidelity, readRequest, readRevision, requestDir, requestsDir, revisionAt,
  revisionNumbers, revisionsDir, withFidelity,
};
