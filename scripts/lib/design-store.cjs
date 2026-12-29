'use strict';

const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { featureDir, hashProjectFile, resolveProjectFile } = require('./artifacts.cjs');
const { explainName } = require('./design-names.cjs');
const { ensureLocal } = require('./events.cjs');
const { layout, realPath, toRel } = require('./paths.cjs');
const { rename } = require('./records.cjs');
const { validate } = require('./schema.cjs');
const { misuse } = require('./support.cjs');
const requestSchema = require('../../schemas/design-request.schema.json');
const revisionSchema = require('../../schemas/design-revision.schema.json');

// Where requests for a design and what comes back are kept: design-requests/<n>/revisions/<n> in the folder of the feature. Both
// are written once, as a whole folder, and never changed.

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

function readJson(root, file, schema) {
  const name = toRel(root, file);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw misuse(`${name} cannot be read (${error.code ?? error.message.replace(/\s+/g, ' ')}). Restore it with git`);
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

/**
 * A stored revision as {data, paths, problems}. `paths` are its files from the root of the project, as a PROTO node lists them,
 * and `problems` says which of them are not any more what came back.
 */
function readRevision(root, slug, request, number) {
  const dir = path.join(revisionsDir(root, slug, request), String(number));
  assertInside(root, dir);
  const data = readJson(root, path.join(dir, 'revision.json'), revisionSchema);
  const problems = [];
  const paths = [];
  for (const { path: name, sha256 } of data.files) {
    const reason = explainName(name);
    const rel = `${toRel(root, dir)}/${name}`;
    const found = reason ? null : hashProjectFile(root, rel);
    if (reason) problems.push(reason);
    else if (!found) problems.push(`${rel} is gone or cannot be read`);
    else if (found !== sha256) problems.push(`${rel} was changed after it was stored`);
    if (!reason) paths.push(rel);
  }
  return { data, paths, problems };
}

module.exports = { addNumbered, readRequest, readRevision, requestDir, requestsDir, revisionNumbers, revisionsDir };
