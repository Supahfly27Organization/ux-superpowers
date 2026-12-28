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
// Conditions that the schema validator cannot express.
const NEEDED_BY_DECISION = { reject: ['reason'], waive: ['reason', 'expires'], exception: ['reason', 'expires'] };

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

/** Adds one record that is never changed again. Returns its file name. */
function writeRecord(dir, record) {
  const name = `${Date.now().toString(36)}-${contentHash(record)}.json`;
  const target = path.join(dir, name);
  // Unique per writer: two processes may write the same record in the same millisecond.
  const temporary = `${target}.${randomBytes(6).toString('hex')}.tmp`;
  fs.mkdirSync(dir, { recursive: true });
  try {
    fs.writeFileSync(temporary, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx', flush: true });
    rename(temporary, target);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
  return name;
}

function check(schema, data) {
  const errors = validate(schema, data);
  if (data?.schema === 'ux/decision@1') {
    for (const field of NEEDED_BY_DECISION[data.decision] ?? []) {
      if (!Object.hasOwn(data, field)) errors.push(`/${field}: is required`);
    }
  }
  return errors;
}

function readRecord(dir, file, schema) {
  if (!file.endsWith('.json')) return { errors: ['is not a record file'] };
  let data;
  try {
    data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    return { errors: [`cannot be read: ${error.message.replace(/\s+/g, ' ')}`] };
  }
  if (!file.endsWith(`-${contentHash(data)}.json`)) return { errors: ['content does not match its name'] };
  return { data, errors: check(schema, data) };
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
    if (errors.length) problems.push(...errors.map((error) => `${file}: ${error}`));
    else records.push({ file, data });
  }
  return { records, problems };
}

module.exports = { writeRecord, readRecords };
