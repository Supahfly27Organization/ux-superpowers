'use strict';

const { randomBytes, randomInt } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { canonicalJson, sha256 } = require('./hash.cjs');
const { validate } = require('./schema.cjs');

const RENAME_ATTEMPTS = 60;
const MAX_DELAY_MS = 30;
// Files that operating systems and editors create on their own. Dot files are skipped too.
const SYSTEM_FILES = new Set(['Thumbs.db', 'desktop.ini']);
const RECORD_NAME = /^[0-9a-z]+-[0-9a-f]{12}\.json$/;
// Conditions that the schema validator cannot express. A Map, so "constructor" is just an unknown decision.
const NEEDED_BY_DECISION = new Map([
  ['reject', ['reason']],
  ['waive', ['reason', 'expires']],
  ['exception', ['reason', 'expires']],
]);
const DATE_FIELDS = ['at', 'expires'];

const contentHash = (record) => sha256(canonicalJson(record)).slice(0, 12);

function pause(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Windows refuses a rename while a scanner or another process holds one of the files. */
function rename(from, to) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return fs.renameSync(from, to);
    } catch (error) {
      if (!['EPERM', 'EBUSY'].includes(error.code) || attempt === RENAME_ATTEMPTS) throw error;
      pause(randomInt(1, MAX_DELAY_MS));
    }
  }
}

/** Writes a new file and waits until it is on disk. */
function writeDurably(file, text) {
  const handle = fs.openSync(file, 'wx');
  try {
    fs.writeFileSync(handle, text);
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
}

/** Writes a file beside its place and then renames it, so that nobody finds half a file. */
function writeWhole(target, text) {
  // Unique per writer: two processes may write the same record in the same millisecond.
  const temporary = `${target}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    writeDurably(temporary, text);
    rename(temporary, target);
  } catch (error) {
    try {
      fs.rmSync(temporary, { force: true });
    } catch {
      // The leftover .tmp file is ignored by readers. The first error is the one that matters.
    }
    throw error;
  }
}

/** Adds one record that is never changed again. Returns its file name. */
function writeRecord(dir, record) {
  const name = `${Date.now().toString(36)}-${contentHash(record)}.json`;
  fs.mkdirSync(dir, { recursive: true });
  writeWhole(path.join(dir, name), `${JSON.stringify(record, null, 2)}\n`);
  return name;
}

/** Date.parse reads 31 February as 3 March, which would make a waiver last longer than written. */
function isImpossibleDate(value) {
  const date = String(value).slice(0, 10);
  const day = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && !day.toISOString().startsWith(date);
}

/** What is wrong with the content of a record, the conditions that its schema cannot express included. */
function checkRecord(schema, data) {
  const errors = validate(schema, data);
  if (data?.schema === 'ux/decision@1') {
    for (const field of NEEDED_BY_DECISION.get(data.decision) ?? []) {
      if (!Object.hasOwn(data, field)) errors.push(`/${field}: is required`);
    }
  }
  for (const field of DATE_FIELDS) {
    if (typeof data?.[field] === 'string' && isImpossibleDate(data[field])) {
      errors.push(`/${field}: is not a date in the calendar`);
    }
  }
  return errors;
}

function readRecord(dir, file, schema) {
  if (!RECORD_NAME.test(file)) return { errors: ['is not a record file'] };
  let data;
  let hash;
  try {
    data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8').replace(/^\uFEFF/, ''));
    // Recurses over the whole value, so a file nested too deeply fails here.
    hash = contentHash(data);
  } catch (error) {
    return { errors: [`cannot be read: ${error.message.replace(/\s+/g, ' ')}`] };
  }
  if (!file.endsWith(`-${hash}.json`)) return { errors: ['content does not match its name'] };
  return { data, errors: checkRecord(schema, data) };
}

/** Every valid record in the folder, ordered by file name. Whatever is left out is named in problems. */
function readRecords(dir, schema) {
  const records = [];
  const problems = [];
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch (error) {
    if (error.code !== 'ENOENT') problems.push(`${path.basename(dir)}: cannot be read: ${error.message}`);
  }
  for (const file of names.sort()) {
    if (file.startsWith('.') || file.endsWith('.tmp') || SYSTEM_FILES.has(file)) continue;
    const { data, errors } = readRecord(dir, file, schema);
    // One at a time: spreading a very long list into push() overflows the stack.
    for (const error of errors) problems.push(`${file}: ${error}`);
    if (!errors.length) records.push({ file, data });
  }
  return { records, problems };
}

module.exports = { checkRecord, pause, rename, writeRecord, writeWhole, readRecords };
