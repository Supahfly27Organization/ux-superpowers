'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { loadConfig } = require('../scripts/lib/config.cjs');
const { writeRecord, readRecords } = require('../scripts/lib/records.cjs');
const { canonicalJson, sha256 } = require('../scripts/lib/hash.cjs');
const { makeProject } = require('./helpers.cjs');

const decisionSchema = require('../schemas/decision.schema.json');
const evidenceSchema = require('../schemas/evidence.schema.json');
const findingSchema = require('../schemas/finding.schema.json');

const RECORDS_LIB = path.join(__dirname, '..', 'scripts', 'lib', 'records.cjs');
const CONFIG = 'docs/ux-superpowers/config.json';

const decision = {
  schema: 'ux/decision@1',
  decision: 'approve',
  feature: 'checkout',
  checkpoint: 'design',
  covers: { 'SCR-pay-k7q2': { own: 'a1', deps: { 'CMP-button-a3dd': 'b2' } } },
  approver: { type: 'human', id: 'sam', assurance: 'local-prompt' },
  at: '2026-12-28T16:20:00.000Z',
};
const waiver = { ...decision, decision: 'waive', reason: 'demo', expires: '2027-01-31T23:59:59Z' };
const evidence = {
  schema: 'ux/evidence@1',
  check: 'engineering-tests',
  feature: 'checkout',
  verdict: 'pass',
  covers: { 'AC-pay-k7q2': 'a1' },
  sources: { 'src/pay.tsx': 'c3' },
  producer: { type: 'agent', id: '8f21', role: 'tester' },
  at: '2026-12-28T16:20:00Z',
};
const finding = {
  schema: 'ux/finding@1',
  id: 'F-1',
  feature: 'checkout',
  severity: 'critical',
  status: 'open',
  nodes: ['SCR-pay-k7q2'],
  evidence: 'No focus order',
  recommendation: 'Add one',
  at: '2026-12-28T16:20:00Z',
};

function recordDir(t) {
  const project = makeProject();
  t.after(project.cleanup);
  return path.join(project.root, 'decisions');
}

/** Puts a file in place under the name its content would get, without going through writeRecord. */
function plant(dir, content, text = JSON.stringify(content)) {
  const file = `lz-${sha256(canonicalJson(content)).slice(0, 12)}.json`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
  return file;
}

test('a written record is read back under a time and content name', (t) => {
  const dir = recordDir(t);
  const file = writeRecord(dir, decision);
  assert.match(file, /^[0-9a-z]+-[0-9a-f]{12}\.json$/);
  assert.equal(file.split('-')[1], `${sha256(canonicalJson(decision)).slice(0, 12)}.json`);
  assert.deepEqual(readRecords(dir, decisionSchema), { records: [{ file, data: decision }], problems: [] });
  assert.deepEqual(fs.readdirSync(dir), [file]);
});

test('a missing record folder means no records', (t) => {
  assert.deepEqual(readRecords(recordDir(t), decisionSchema), { records: [], problems: [] });
});

test('a record folder that cannot be listed is a problem', (t) => {
  const dir = recordDir(t);
  fs.writeFileSync(dir, 'not a folder');
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 0);
  assert.match(problems[0], /^decisions: cannot be read/);
});

test('records come back ordered by file name', (t) => {
  const dir = recordDir(t);
  const names = ['c', 'a', 'b'].map((feature) => writeRecord(dir, { ...decision, feature }));
  const read = readRecords(dir, decisionSchema).records.map((r) => r.file);
  assert.deepEqual(read, [...names].sort());
});

test('an edited record is ignored and reported', (t) => {
  const dir = recordDir(t);
  const file = writeRecord(dir, decision);
  fs.writeFileSync(path.join(dir, file), JSON.stringify({ ...decision, reason: 'changed' }));
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 0);
  assert.equal(problems[0], `${file}: content does not match its name`);
});

test('a record is still valid after git changes its line endings', (t) => {
  const dir = recordDir(t);
  const file = path.join(dir, writeRecord(dir, decision));
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.includes('\n'), 'records are written on several lines, so merges stay readable');
  fs.writeFileSync(file, text.replaceAll('\n', '\r\n'));
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 1);
  assert.deepEqual(problems, []);
});

test('a record saved with a byte order mark is still valid', (t) => {
  const dir = recordDir(t);
  const file = path.join(dir, writeRecord(dir, decision));
  fs.writeFileSync(file, `\uFEFF${fs.readFileSync(file, 'utf8')}`);
  assert.equal(readRecords(dir, decisionSchema).records.length, 1);
});

test('a leftover .tmp file is ignored', (t) => {
  const dir = recordDir(t);
  writeRecord(dir, decision);
  fs.writeFileSync(path.join(dir, 'x.json.tmp'), '{"half');
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 1);
  assert.deepEqual(problems, []);
});

test('files made by the operating system are ignored', (t) => {
  const dir = recordDir(t);
  writeRecord(dir, decision);
  for (const name of ['.DS_Store', 'Thumbs.db', 'desktop.ini']) fs.writeFileSync(path.join(dir, name), 'x');
  assert.deepEqual(readRecords(dir, decisionSchema).problems, []);
});

test('every other unreadable entry is reported with its name, and the rest still load', (t) => {
  const dir = recordDir(t);
  writeRecord(dir, decision);
  fs.writeFileSync(path.join(dir, 'broken.json'), '<<<<<<< HEAD\n{}');
  fs.writeFileSync(path.join(dir, 'stray.json.orig'), '{}');
  fs.mkdirSync(path.join(dir, 'folder.json'));
  const renamed = plant(dir, waiver);
  fs.renameSync(path.join(dir, renamed), path.join(dir, 'copy of waiver.json'));

  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 1);
  assert.deepEqual(
    problems.map((p) => p.split(':')[0]),
    ['broken.json', 'copy of waiver.json', 'folder.json', 'stray.json.orig'],
  );
});

test('a record of another kind is invalid', (t) => {
  const dir = recordDir(t);
  writeRecord(dir, evidence);
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 0);
  assert.ok(problems.some((p) => p.endsWith('/schema: must be "ux/decision@1"')));
});

test('a waiver without an expiry date is invalid', (t) => {
  const dir = recordDir(t);
  const { expires, ...endless } = waiver;
  const file = writeRecord(dir, endless);
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 0);
  assert.deepEqual(problems, [`${file}: /expires: is required`]);
});

test('reject, waive and exception need a reason; approve does not', (t) => {
  const dir = recordDir(t);
  const { reason, ...noReason } = waiver;
  for (const kind of ['reject', 'waive', 'exception']) writeRecord(dir, { ...noReason, decision: kind });
  writeRecord(dir, decision);
  writeRecord(dir, { ...decision, decision: 'reject', reason: 'wrong layout' });
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 2);
  assert.equal(problems.filter((p) => p.endsWith('/reason: is required')).length, 3);
});

test('a date that cannot be compared is invalid', (t) => {
  const dir = recordDir(t);
  for (const expires of ['never', '2027-13-01T00:00:00Z', '2027-01-31T10:00:00']) {
    writeRecord(dir, { ...waiver, expires });
  }
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 0);
  assert.equal(problems.length, 3);
});

test('complete evidence and findings are valid', (t) => {
  for (const [schema, record] of [[evidenceSchema, evidence], [findingSchema, finding]]) {
    const dir = recordDir(t);
    writeRecord(dir, record);
    assert.deepEqual(readRecords(dir, schema).problems, []);
    assert.equal(readRecords(dir, schema).records.length, 1);
  }
});

test('every required record field is enforced', (t) => {
  const samples = [[decisionSchema, decision], [evidenceSchema, evidence], [findingSchema, finding]];
  for (const [schema, record] of samples) {
    for (const field of Object.keys(record)) {
      const dir = recordDir(t);
      const { [field]: omitted, ...partial } = record;
      const file = writeRecord(dir, partial);
      assert.deepEqual(readRecords(dir, schema).problems, [`${file}: /${field}: is required`]);
    }
  }
});

test('twenty-four processes writing at once lose nothing', async (t) => {
  const dir = recordDir(t);
  const script = `
    const { writeRecord } = require(process.argv[1]);
    const record = JSON.parse(process.argv[3]);
    for (let i = 0; i < 25; i += 1) writeRecord(process.argv[2], { ...record, feature: process.argv[4] + '-' + i });
  `;
  const run = (worker) =>
    new Promise((resolve, reject) => {
      const args = ['-e', script, RECORDS_LIB, dir, JSON.stringify(decision), `w${worker}`];
      const child = spawn(process.execPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', (chunk) => (stderr += chunk));
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(stderr))));
    });
  await Promise.all(Array.from({ length: 24 }, (_, worker) => run(worker)));

  const { records, problems } = readRecords(dir, decisionSchema);
  assert.deepEqual(problems, []);
  assert.equal(records.length, 600);
  assert.equal(new Set(records.map((r) => r.data.feature)).size, 600);
});

const defaults = {
  schema: 'ux/config@1',
  enforcement: 'warn',
  modules: ['ux', 'frontend'],
  ui: { include: [], exclude: ['**/*.test.*', '**/*.spec.*', '**/*.stories.*'], unknown: 'warn' },
  approvals: {
    brief: 'human',
    structure: 'human',
    design: 'human',
    handoff: 'agent',
    verified: 'computed',
    releaseAssurance: 'local-prompt',
    neverWaive: [],
  },
  retries: { stopBlocks: 2 },
};

function configOf(t, content) {
  const project = makeProject(content === undefined ? {} : { [CONFIG]: content });
  t.after(project.cleanup);
  return loadConfig(project.root);
}

test('a missing or empty config gives the defaults', (t) => {
  assert.deepEqual(configOf(t), { config: defaults, errors: [] });
  assert.deepEqual(configOf(t, {}), { config: defaults, errors: [] });
});

test('set keys are merged over the defaults', (t) => {
  const { config, errors } = configOf(t, `\uFEFF{"enforcement": "block", "ui": {"include": ["src/**"]}}`);
  assert.deepEqual(errors, []);
  assert.deepEqual(config, { ...defaults, enforcement: 'block', ui: { ...defaults.ui, include: ['src/**'] } });
});

test('changing a loaded config does not change the defaults', (t) => {
  configOf(t).config.ui.exclude.push('x');
  assert.deepEqual(configOf(t).config, defaults);
});

test('a broken config falls back to warn and reports it', (t) => {
  const { config, errors } = configOf(t, '{"enforcement": "block",');
  assert.equal(config.enforcement, 'warn');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^config\.json: /);
});

test('a misspelled key is reported and nothing from that file is used', (t) => {
  const { config, errors } = configOf(t, { enforcment: 'block', modules: ['ux'], ui: { includes: [] } });
  assert.deepEqual(config, defaults);
  assert.deepEqual(errors, ['config.json: /enforcment: is not allowed', 'config.json: /ui/includes: is not allowed']);
});

test('a wrong value is reported', (t) => {
  for (const content of [{ enforcement: 'strict' }, { modules: ['fronted'] }, { retries: { stopBlocks: '2' } }, []]) {
    const { config, errors } = configOf(t, content);
    assert.deepEqual(config, defaults);
    assert.equal(errors.length, 1);
  }
});

test('a config that cannot be read is reported', (t) => {
  const project = makeProject({ [`${CONFIG}/x`]: '' });
  t.after(project.cleanup);
  assert.equal(loadConfig(project.root).errors.length, 1);
});

/** Makes the next renames fail the way Windows does while another process holds a file. */
function refuseRenames(t, times) {
  const rename = fs.renameSync;
  let calls = 0;
  t.mock.method(fs, 'renameSync', (from, to) => {
    calls += 1;
    if (calls <= times) throw Object.assign(new Error('refused'), { code: 'EPERM' });
    rename(from, to);
  });
}

test('a refused rename is tried again', (t) => {
  const dir = recordDir(t);
  refuseRenames(t, 3);
  const file = writeRecord(dir, decision);
  assert.deepEqual(fs.readdirSync(dir), [file]);
});

test('a rename that stays refused is an error and leaves no file behind', (t) => {
  const dir = recordDir(t);
  refuseRenames(t, Infinity);
  assert.throws(() => writeRecord(dir, decision), { code: 'EPERM' });
  assert.deepEqual(fs.readdirSync(dir), []);
});

const nested = (levels) => `${'['.repeat(levels)}${']'.repeat(levels)}`;

/** One bad record must be named in problems while the good one next to it still loads. */
function assertOnlyTheBadOneIsLeftOut(t, file, text, problem) {
  const dir = recordDir(t);
  const good = writeRecord(dir, decision);
  fs.writeFileSync(path.join(dir, file), text);
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.deepEqual(records.map((r) => r.file), [good]);
  assert.ok(problems.length > 0);
  assert.ok(problems.every((p) => p.startsWith(`${file}: `)));
  assert.match(problems.join('\n'), problem);
}

test('a record nested too deeply to hash is reported', (t) => {
  for (const levels of [2000, 100_000]) {
    const text = `{"schema": "ux/decision@1", "extra": ${nested(levels)}}`;
    assertOnlyTheBadOneIsLeftOut(t, 'lz-000000000000.json', text, /cannot be read|does not match/);
  }
});

test('a decision named like a member of every object is reported', (t) => {
  for (const kind of ['constructor', 'toString', '__proto__', { toString: null, valueOf: null }]) {
    const record = { ...decision, decision: kind };
    const file = `lz-${sha256(canonicalJson(record)).slice(0, 12)}.json`;
    assertOnlyTheBadOneIsLeftOut(t, file, JSON.stringify(record), /\/decision: must be one of/);
  }
});

test('a record with a very large number of errors is reported', (t) => {
  const record = { ...decision, supersedes: new Array(200_000).fill(0) };
  const file = `lz-${sha256(canonicalJson(record)).slice(0, 12)}.json`;
  assertOnlyTheBadOneIsLeftOut(t, file, JSON.stringify(record), /\/supersedes\/199999: /);
});

test('only a whole record name is accepted', (t) => {
  const dir = recordDir(t);
  const good = writeRecord(dir, decision);
  const copies = [`copy of ${good}`, `x-${good}`, `Copy_${good}`];
  for (const copy of copies) fs.copyFileSync(path.join(dir, good), path.join(dir, copy));
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.deepEqual(records.map((r) => r.file), [good]);
  assert.equal(problems.length, copies.length);
  assert.ok(problems.every((p) => p.endsWith(': is not a record file')));
});

test('a feature that is not a slug is invalid in every kind of record', (t) => {
  const samples = [[decisionSchema, decision], [evidenceSchema, evidence], [findingSchema, finding]];
  for (const [schema, record] of samples) {
    const dir = recordDir(t);
    for (const feature of ['../../Not a slug', 'Checkout', 'a--b', '-a', 'a-']) writeRecord(dir, { ...record, feature });
    writeRecord(dir, { ...record, feature: 'project' });
    const { records, problems } = readRecords(dir, schema);
    assert.equal(records.length, 1);
    assert.equal(problems.filter((p) => p.includes('/feature: must match')).length, 5);
  }
});

test('a date that is not in the calendar is invalid', (t) => {
  const dir = recordDir(t);
  writeRecord(dir, { ...waiver, expires: '2027-02-31T00:00:00Z' });
  writeRecord(dir, { ...waiver, expires: '2027-02-29T00:00:00Z' });
  writeRecord(dir, { ...decision, at: '2027-04-31T10:00:00+02:00' });
  writeRecord(dir, { ...waiver, expires: '2028-02-29T23:30:00-05:00' });
  const { records, problems } = readRecords(dir, decisionSchema);
  assert.equal(records.length, 1);
  assert.deepEqual(problems.map((p) => p.replace(/^[^:]+: /, '')).sort(), [
    '/at: is not a date in the calendar',
    '/expires: is not a date in the calendar',
    '/expires: is not a date in the calendar',
  ]);

  for (const [schema, record] of [[evidenceSchema, evidence], [findingSchema, finding]]) {
    const other = recordDir(t);
    writeRecord(other, { ...record, at: '2027-02-31T00:00:00Z' });
    assert.equal(readRecords(other, schema).records.length, 0);
  }
});

test('a failed cleanup does not hide why the record was not written', (t) => {
  const dir = recordDir(t);
  refuseRenames(t, Infinity);
  t.mock.method(fs, 'rmSync', () => {
    throw new Error('cleanup failed');
  }, { times: 1 });
  assert.throws(() => writeRecord(dir, decision), { code: 'EPERM' });
});

test('a record is flushed to disk before it gets its name', (t) => {
  const dir = recordDir(t);
  const calls = [];
  for (const name of ['fsyncSync', 'renameSync']) {
    const real = fs[name];
    t.mock.method(fs, name, (...args) => {
      calls.push(name);
      return real(...args);
    });
  }
  writeRecord(dir, decision);
  assert.deepEqual(calls, ['fsyncSync', 'renameSync']);
});

test('a config nested too deeply is reported', (t) => {
  for (const levels of [2000, 50_000]) {
    const { config, errors } = configOf(t, `{"enforcement": ${nested(levels)}}`);
    assert.deepEqual(config, defaults);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^config\.json: /);
  }
});

test('the number of stop blocks cannot be negative', (t) => {
  const { config, errors } = configOf(t, { retries: { stopBlocks: -1 } });
  assert.deepEqual(config, defaults);
  assert.deepEqual(errors, ['config.json: /retries/stopBlocks: must be 0 or more']);
  assert.equal(configOf(t, { retries: { stopBlocks: 0 } }).config.retries.stopBlocks, 0);
});
