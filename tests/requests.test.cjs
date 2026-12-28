'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { loadFeature } = require('../scripts/lib/artifacts.cjs');
const { coversFor, deriveFeature } = require('../scripts/lib/derive.cjs');
const { appendEvent, authorship, authorsOf } = require('../scripts/lib/events.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { readRecords } = require('../scripts/lib/records.cjs');
const { createRequest, decideByHuman, pendingRequests } = require('../scripts/lib/requests.cjs');
const { makeFeature, makeNode } = require('./helpers.cjs');
const decisionSchema = require('../schemas/decision.schema.json');

const REQUESTS_LIB = path.join(__dirname, '..', 'scripts', 'lib', 'requests.cjs');
const CONFIG = 'docs/ux-superpowers/config.json';
const HOUR = 3_600_000;
const later = (hours) => new Date(Date.now() + hours * HOUR);
const structure = { feature: 'checkout', checkpoint: 'structure', kind: 'approve' };
const waiver = { ...structure, kind: 'waive', reason: 'demo on Friday', until: later(240).toISOString() };
const exception = { feature: 'checkout', checkpoint: 'verified', kind: 'exception', reason: 'outage', until: waiver.until };

function setup(t, options) {
  const feature = makeFeature(options);
  t.after(feature.cleanup);
  return feature;
}

/** The decision records of an owner. Fails when one of them is not valid. */
function decisions({ root }, owner = 'features/checkout') {
  const { records, problems } = readRecords(path.join(root, 'docs/ux-superpowers', owner, 'decisions'), decisionSchema);
  assert.deepEqual(problems, []);
  return records;
}

const requestFiles = ({ root }) => fs.readdirSync(path.join(root, '.ux-superpowers/requests'));
const approve = ({ root }, code, more) => decideByHuman(root, { code, action: 'approve', ...more });
const reject = ({ root }, code, more) => decideByHuman(root, { code, action: 'reject', ...more });

function assertRefused(feature, result, pattern) {
  assert.equal(result.ok, false);
  assert.equal(result.file, undefined);
  assert.match(result.message, /Nothing was recorded/);
  assert.match(result.message, pattern);
  assert.equal(decisions(feature).length, 0);
}

// ---- Codes

test('a request returns a code, what it covers, and an end after 72 hours', (t) => {
  const { root } = setup(t);
  const now = new Date('2026-12-28T10:00:00Z');
  const request = createRequest(root, { ...structure, now });
  assert.match(request.code, /^[a-z2-7]{6}$/);
  assert.deepEqual(request.covers, coversFor(root, 'checkout', 'structure'));
  assert.equal(request.expires, '2026-12-31T10:00:00.000Z');
  assert.equal(fs.readFileSync(path.join(root, '.ux-superpowers/.gitignore'), 'utf8').trim(), '*');
});

test('a code works once', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  assert.equal(approve(feature, code).ok, true);
  assert.match(approve(feature, code).message, /already used or unknown/);
  assert.equal(decisions(feature).length, 1);
  assert.deepEqual(requestFiles(feature), [`${code}.used`]);
});

test('a used code stays used when its request file could not be deleted', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  const file = `.ux-superpowers/requests/${code}.json`;
  const text = feature.read(file);
  approve(feature, code);
  feature.write(file, text);
  assert.deepEqual(pendingRequests(feature.root), []);
  assert.match(approve(feature, code).message, /already used or unknown/);
});

test('an approval records what was covered, who signed and how', (t) => {
  const feature = setup(t);
  const { code, covers } = createRequest(feature.root, structure);
  const now = later(1);
  const result = approve(feature, code, { sessionId: 's-1', now });
  const [{ file, data }] = decisions(feature);
  assert.equal(result.file, `${feature.dir}/decisions/${file}`);
  assert.deepEqual(data, {
    schema: 'ux/decision@1',
    decision: 'approve',
    feature: 'checkout',
    checkpoint: 'structure',
    covers,
    approver: { type: 'human', id: data.approver.id, assurance: 'local-prompt' },
    at: now.toISOString(),
    request: code,
  });
  assert.ok(data.approver.id);
  assert.equal(deriveFeature(feature.root, 'checkout').nodes['REQ-pay-aaaa'], 'approved');
});

test('a code does not work after the design changed', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  feature.editNode('screens.json', 'SCR-pay-aaaa', { title: 'Pay later' });
  assertRefused(feature, approve(feature, code), /changed since this request/);
});

test('a code does not work after a dependency outside the checkpoint changed', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  feature.editNode('components.json', 'CMP-button-aaaa', { title: 'Link' }, 'project');
  assertRefused(feature, approve(feature, code), /changed since this request/);
});

test('codes ignore case and surrounding spaces', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  assert.equal(approve(feature, ` ${code.toUpperCase()} \n`).ok, true);
});

test('a mistyped code, no code and a path are refused', (t) => {
  const feature = setup(t);
  createRequest(feature.root, structure);
  for (const code of ['aaaaaa', '', undefined, '../../x', 'ab3d5f7']) {
    assertRefused(feature, approve(feature, code), /already used or unknown/);
  }
  assert.equal(requestFiles(feature).length, 1);
});

test('an expired code is refused, for approving and for rejecting', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  assertRefused(feature, approve(feature, code, { now: later(73) }), /expired.*ux\.cjs" request checkout structure/s);
  assertRefused(feature, reject(feature, code, { reason: 'no', now: later(73) }), /expired/);
  assert.equal(approve(feature, code, { now: later(71) }).ok, true);
});

test('an unknown action records nothing', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  assertRefused(feature, decideByHuman(feature.root, { code, action: 'Approve' }), /approve or reject/);
});

test('a damaged request file is refused with a message', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  for (const text of ['{ "code":', 'null', '{}']) {
    feature.write(`.ux-superpowers/requests/${code}.json`, text);
    assertRefused(feature, approve(feature, code), /cannot be read/);
    assert.deepEqual(pendingRequests(feature.root), []);
  }
});

test('a code still works after the record could not be written', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  feature.write(`${feature.dir}/decisions`, 'a file where the folder belongs');
  const failed = approve(feature, code);
  assert.equal(failed.ok, false);
  assert.match(failed.message, /Nothing was recorded/);
  fs.rmSync(path.join(feature.root, feature.dir, 'decisions'));
  assert.equal(approve(feature, code).ok, true);
});

test('two processes that decide with the same code at once record one decision', async (t) => {
  const feature = setup(t);
  const program = `
    const { decideByHuman } = require(${JSON.stringify(REQUESTS_LIB)});
    process.on('message', (input) => process.send(decideByHuman(${JSON.stringify(feature.root)}, input)));
    process.send('ready');`;
  const children = [0, 1].map(() => spawn(process.execPath, ['-e', program], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }));
  t.after(() => children.forEach((child) => child.kill()));
  await Promise.all(children.map((child) => once(child, 'message')));

  // Renaming the request instead of creating a file fails here within a few rounds on Windows.
  const rounds = 25;
  for (let round = 1; round <= rounds; round += 1) {
    const { code } = createRequest(feature.root, structure);
    const answers = Promise.all(children.map((child) => once(child, 'message')));
    for (const child of children) child.send({ code, action: 'approve' });
    const results = (await answers).map(([result]) => result);
    assert.deepEqual(results.map(({ ok }) => ok).sort(), [false, true], JSON.stringify(results));
    assert.match(results.find(({ ok }) => !ok).message, /already used or unknown/);
    assert.equal(decisions(feature).length, round);
  }
});

// ---- Rejections

test('a rejection needs a reason', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  assertRefused(feature, reject(feature, code), /reason/);
  assertRefused(feature, reject(feature, code, { reason: '  ' }), /reason/);
  const result = reject(feature, code, { reason: ' Too many steps ' });
  assert.equal(result.ok, true);
  const [{ data }] = decisions(feature);
  assert.equal(data.decision, 'reject');
  assert.equal(data.reason, 'Too many steps');
  assert.equal(data.approver.type, 'human');
  assert.equal(deriveFeature(feature.root, 'checkout').checkpoints.structure.status, 'rejected');
});

test('approving rejected content lists the rejection in supersedes and overrides it', (t) => {
  const feature = setup(t);
  reject(feature, createRequest(feature.root, structure).code, { reason: 'Too many steps' });
  const rejection = decisions(feature)[0].file;
  const result = approve(feature, createRequest(feature.root, structure).code);
  assert.match(result.message, /overrides/i);
  const approval = decisions(feature).find(({ data }) => data.decision === 'approve');
  assert.deepEqual(approval.data.supersedes, [rejection]);
  assert.equal(deriveFeature(feature.root, 'checkout').nodes['REQ-pay-aaaa'], 'approved');

  // It is settled now, so a further approval has nothing to override.
  approve(feature, createRequest(feature.root, structure).code);
  assert.equal(decisions(feature).filter(({ data }) => data.supersedes).length, 1);
});

test('a waiver of rejected content lists the rejection too', (t) => {
  const feature = setup(t);
  reject(feature, createRequest(feature.root, structure).code, { reason: 'Too many steps' });
  approve(feature, createRequest(feature.root, waiver).code);
  assert.equal(deriveFeature(feature.root, 'checkout').checkpoints.structure.status, 'waived');
});

test('a rejection of older content is not overridden', (t) => {
  const feature = setup(t);
  reject(feature, createRequest(feature.root, structure).code, { reason: 'Too many steps' });
  for (const [file, id] of [
    ['requirements.json', 'REQ-pay-aaaa'], ['requirements.json', 'US-pay-aaaa'],
    ['screens.json', 'FLOW-pay-aaaa'], ['screens.json', 'SCR-pay-aaaa'],
  ]) feature.editNode(file, id, { title: 'New' });
  feature.write(`${feature.dir}/brief.md`, '# New\n');
  feature.write(`${feature.dir}/blueprint.md`, '# New\n');
  approve(feature, createRequest(feature.root, structure).code);
  assert.equal(decisions(feature).find(({ data }) => data.decision === 'approve').data.supersedes, undefined);
});

test('a code does not override a rejection that came after the request', (t) => {
  const feature = setup(t);
  const first = createRequest(feature.root, structure).code;
  reject(feature, createRequest(feature.root, structure).code, { reason: 'Too many steps' });
  const result = approve(feature, first);
  assert.equal(result.ok, false);
  assert.match(result.message, /rejected.*Too many steps/s);
  assert.equal(decisions(feature).length, 1);
});

// ---- Waivers and exceptions

test('a waiver request needs a reason and an end date', (t) => {
  const { root } = setup(t);
  assert.throws(() => createRequest(root, { ...waiver, reason: undefined }), /reason/);
  assert.throws(() => createRequest(root, { ...waiver, reason: ' ' }), /reason/);
  assert.throws(() => createRequest(root, { ...waiver, until: undefined }), /until/);
});

test('an end date lasts until the end of that day in UTC', (t) => {
  const { root } = setup(t);
  const now = new Date('2026-12-28T10:00:00Z');
  const { code } = createRequest(root, { ...waiver, until: '2026-12-28', now });
  decideByHuman(root, { code, action: 'approve', now });
  assert.equal(decisions({ root })[0].data.expires, '2026-12-28T23:59:59.999Z');
});

test('an end time may have an offset; a wrong or past one is refused', (t) => {
  const { root } = setup(t);
  const now = new Date('2026-12-28T10:00:00Z');
  const ask = (until) => createRequest(root, { ...waiver, until, now });
  decideByHuman(root, { code: ask('2026-12-28T12:00:00+01:00').code, action: 'approve', now });
  assert.equal(decisions({ root })[0].data.expires, '2026-12-28T11:00:00.000Z');
  for (const until of ['2026-12-27', '2026-12-28T10:00:00Z']) assert.throws(() => ask(until), /until.*future/);
  for (const until of ['2027-02-31', '2027-13-01', 'tomorrow', '2027-01-31T10:00:00', '2027-02-31T10:00:00Z']) {
    assert.throws(() => ask(until), /until.*date/);
  }
});

test('confirming a waiver request records decision "waive"', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, waiver);
  const result = approve(feature, code);
  assert.match(result.message, /waive/i);
  const [{ data }] = decisions(feature);
  assert.equal(data.decision, 'waive');
  assert.equal(data.approver.type, 'human');
  assert.equal(data.reason, 'demo on Friday');
  assert.equal(data.expires, waiver.until);
  assert.equal(deriveFeature(feature.root, 'checkout').checkpoints.structure.status, 'waived');
});

test('a waiver whose end date has passed cannot be confirmed any more', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, { ...waiver, until: later(2).toISOString() });
  assertRefused(feature, approve(feature, code, { now: later(3) }), /end date/);
});

test('refusing a waiver request does not reject the content', (t) => {
  const feature = setup(t);
  approve(feature, createRequest(feature.root, structure).code);
  const { code } = createRequest(feature.root, waiver);
  const result = reject(feature, code, { reason: 'Do it properly' });
  assert.equal(result.ok, true);
  const { data } = decisions(feature).find((record) => record.data.decision === 'reject');
  assert.deepEqual(data.covers, {});
  assert.equal(data.request, code);
  assert.equal(deriveFeature(feature.root, 'checkout').nodes['REQ-pay-aaaa'], 'approved');
});

test('a request that can no longer be confirmed can still be refused', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, waiver);
  feature.write(CONFIG, { schema: 'ux/config@1', approvals: { neverWaive: ['structure'] } });
  assert.equal(reject(feature, code, { reason: 'Do it properly' }).ok, true);
});

test('a checkpoint or a check listed in neverWaive cannot be waived', (t) => {
  const feature = setup(t);
  for (const [name, checkpoint] of [['structure', 'structure'], ['ux-critique', 'design'], ['ux-verification', 'verified']]) {
    feature.write(CONFIG, { schema: 'ux/config@1' });
    const { code } = createRequest(feature.root, { ...waiver, checkpoint });
    feature.write(CONFIG, { schema: 'ux/config@1', approvals: { neverWaive: [name] } });
    assertRefused(feature, approve(feature, code), new RegExp(`neverWaive.*${name}|${name}.*neverWaive`));
  }
});

test('neverWaive holds for a check that this type of change does not need', (t) => {
  const feature = setup(t, { changeType: 'bugfix' });
  const { code } = createRequest(feature.root, { ...waiver, checkpoint: 'verified' });
  feature.write(CONFIG, { schema: 'ux/config@1', approvals: { neverWaive: ['frontend-review'] } });
  assertRefused(feature, approve(feature, code), /neverWaive/);
});

test('a neverWaive check of another checkpoint does not matter, nor does it stop an approval', (t) => {
  const feature = setup(t);
  feature.write(CONFIG, { schema: 'ux/config@1', approvals: { neverWaive: ['ux-critique', 'handoff'] } });
  assert.equal(approve(feature, createRequest(feature.root, waiver).code).ok, true);
  assert.equal(approve(feature, createRequest(feature.root, { ...structure, checkpoint: 'design' }).code).ok, true);
});

test('nothing can be waived while the policy cannot be read', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, waiver);
  feature.write(CONFIG, '{ broken');
  assertRefused(feature, approve(feature, code), /config\.json/);
});

test('an exception is only for an emergency and lets verified through', (t) => {
  const plain = setup(t);
  assert.throws(() => createRequest(plain.root, exception), /emergency/);

  const feature = setup(t, { changeType: 'emergency' });
  assert.throws(() => createRequest(feature.root, { ...exception, reason: undefined }), /reason/);
  assert.throws(() => createRequest(feature.root, { ...exception, checkpoint: 'design' }), /verified/);
  const { code } = createRequest(feature.root, exception);
  assert.equal(approve(feature, code).ok, true);
  const [{ data }] = decisions(feature);
  assert.equal(data.decision, 'exception');
  assert.equal(data.checkpoint, 'verified');
  assert.equal(deriveFeature(feature.root, 'checkout').checkpoints.verified.status, 'waived');
});

test('an exception cannot be confirmed after the change stopped being an emergency', (t) => {
  const feature = setup(t, { changeType: 'emergency' });
  const { code } = createRequest(feature.root, exception);
  feature.edit('feature.json', (data) => { data.changeType = 'feature'; });
  assertRefused(feature, approve(feature, code), /emergency/);
});

// ---- What can be requested

test('the project foundation can be requested and approved', (t) => {
  const feature = setup(t);
  const { code, covers } = createRequest(feature.root, { feature: 'project', checkpoint: 'foundation', kind: 'approve' });
  assert.ok(covers['TOK-color-aaaa']);
  const result = approve(feature, code);
  assert.match(result.file, /^docs\/ux-superpowers\/project\/decisions\//);
  assert.equal(decisions(feature, 'project')[0].data.approver.type, 'human');
});

test('requests that make no sense are refused with the reason', (t) => {
  const { root } = setup(t);
  const bugfix = setup(t, { changeType: 'bugfix' });
  const ask = (more, where = root) => () => createRequest(where, { ...structure, ...more });
  assert.throws(ask({ kind: 'human' }), /kind/);
  assert.throws(ask({ checkpoint: 'desing' }), /no checkpoint "desing"/);
  assert.throws(ask({ checkpoint: 'foundation' }), /project foundation/);
  assert.throws(ask({ feature: 'project' }), /project foundation/);
  assert.throws(ask({ feature: 'refunds' }), /no feature "refunds"/);
  assert.throws(ask({ feature: '../project' }), /no feature/);
  assert.throws(ask({ checkpoint: 'verified' }), /computed/);
  assert.throws(ask({}, bugfix.root), /bugfix/);
});

test('a checkpoint with nothing in it can be waived but not approved', (t) => {
  const feature = setup(t);
  feature.edit('design.json', (data) => { data.nodes = []; });
  assert.throws(() => createRequest(feature.root, { ...structure, checkpoint: 'design' }), /nothing to approve/);
  assert.equal(approve(feature, createRequest(feature.root, { ...waiver, checkpoint: 'design' }).code).ok, true);
});

test('pending requests are those that a person can still confirm', (t) => {
  const { root, editNode } = setup(t);
  assert.deepEqual(pendingRequests(root), []);
  const { code, expires } = createRequest(root, structure);
  const design = createRequest(root, { ...structure, checkpoint: 'design' });
  assert.deepEqual(
    pendingRequests(root).find((request) => request.code === code),
    { code, feature: 'checkout', checkpoint: 'structure', kind: 'approve', expires },
  );
  assert.deepEqual(pendingRequests(root, { now: later(73) }), []);
  editNode('requirements.json', 'US-pay-aaaa', { title: 'New' });
  assert.deepEqual(pendingRequests(root).map((request) => request.code), [design.code]);
});

// ---- Events

const wrote = (subject, id, data) =>
  ({ type: 'artifact.revised', feature: 'checkout', subject, actor: { type: 'agent', id }, data });
const eventFiles = ({ root }) => fs.readdirSync(path.join(root, '.ux-superpowers/events'));
const ownOf = ({ root }, id) => loadFeature(root, 'checkout').nodes.get(id).own;
const shaOf = ({ root }, rel) => hashFile(path.join(root, rel));

/** Logs an edit of an artifact file the way the PostToolUse hook does. */
function logArtifact(feature, name, id) {
  const subject = `${feature.dir}/${name}`;
  const nodes = [...loadFeature(feature.root, 'checkout').nodes.values()].filter((node) => node.file === subject);
  appendEvent(feature.root, wrote(subject, id, {
    sha256: shaOf(feature, subject), nodes: Object.fromEntries(nodes.map((node) => [node.id, node.own])),
  }));
}
const logFile = (feature, rel, id) => appendEvent(feature.root, wrote(rel, id, { sha256: shaOf(feature, rel) }));

test('an event is one line that starts and ends with a newline', (t) => {
  const feature = setup(t);
  appendEvent(feature.root, wrote('a.json', 'a-1', { sha256: 'x' }));
  appendEvent(feature.root, wrote('b.json', 'a-1', { sha256: 'y' }));
  const [file, ...others] = eventFiles(feature);
  assert.deepEqual(others, []);
  assert.match(file, /^events-\d{8}\.jsonl$/);
  const text = feature.read(`.ux-superpowers/events/${file}`);
  assert.match(text, /^\n\{.*\}\n\n\{.*\}\n$/);
  const event = JSON.parse(text.split('\n')[1]);
  assert.ok(Date.parse(event.at));
  assert.equal(event.subject, 'a.json');
  assert.equal(feature.read('.ux-superpowers/.gitignore').trim(), '*');
});

test('a node belongs to whoever first wrote its current content', (t) => {
  const feature = setup(t);
  logArtifact(feature, 'screens.json', 'writer');
  feature.editNode('screens.json', 'FLOW-pay-aaaa', { title: 'New' });
  logArtifact(feature, 'screens.json', 'editor');
  assert.deepEqual(authorsOf(feature.root, { 'SCR-pay-aaaa': ownOf(feature, 'SCR-pay-aaaa') }), ['writer']);
  assert.deepEqual(authorsOf(feature.root, { 'FLOW-pay-aaaa': ownOf(feature, 'FLOW-pay-aaaa') }), ['editor']);
  // The form that decisions use.
  const { 'SCR-pay-aaaa': covered } = coversFor(feature.root, 'checkout', 'structure');
  assert.deepEqual(authorsOf(feature.root, { 'SCR-pay-aaaa': covered }), ['writer']);
});

test('authors are unknown after an edit that was not logged', (t) => {
  const feature = setup(t);
  logArtifact(feature, 'screens.json', 'writer');
  feature.editNode('screens.json', 'SCR-pay-aaaa', { title: 'New' });
  assert.equal(authorsOf(feature.root, { 'SCR-pay-aaaa': ownOf(feature, 'SCR-pay-aaaa') }), null);
  assert.equal(authorsOf(feature.root, { 'SCR-gone-aaaa': 'x' }), null);

  // Which files a component listed cannot be known after it was removed.
  logArtifact(feature, 'handoff.json', 'writer');
  const covers = { 'PCMP-payform-aaaa': ownOf(feature, 'PCMP-payform-aaaa') };
  feature.removeNode('handoff.json', 'PCMP-payform-aaaa');
  assert.equal(authorsOf(feature.root, covers), null);
});

test('the authors of prototype and component files count', (t) => {
  const feature = setup(t);
  for (const [name, id, file] of [
    ['design.json', 'PROTO-pay-aaaa', 'prototype/pay.html'], ['handoff.json', 'PCMP-payform-aaaa', 'src/PayForm.tsx'],
  ]) {
    logArtifact(feature, name, 'planner');
    const covers = { [id]: ownOf(feature, id) };
    assert.equal(authorsOf(feature.root, covers), null);
    logFile(feature, file, 'builder');
    assert.deepEqual(authorsOf(feature.root, covers), ['builder', 'planner']);
    assert.deepEqual(authorship(feature.root, covers), { authors: ['builder', 'planner'], complete: true });
  }
  feature.write('src/PayForm.tsx', 'changed\n');
  const covers = { 'PCMP-payform-aaaa': ownOf(feature, 'PCMP-payform-aaaa') };
  assert.equal(authorsOf(feature.root, covers), null);
  assert.deepEqual(authorship(feature.root, covers), { authors: ['planner'], complete: false });
});

test('a document and a covered file belong to whoever wrote the file', (t) => {
  const feature = setup(t);
  logFile(feature, `${feature.dir}/brief.md`, 'writer');
  logFile(feature, 'src/PayForm.tsx', 'builder');
  const covers = {
    'DOC-brief-aaaa': ownOf(feature, 'DOC-brief-aaaa'),
    'file:src/PayForm.tsx': { own: shaOf(feature, 'src/PayForm.tsx'), deps: {} },
  };
  assert.deepEqual(authorsOf(feature.root, covers), ['builder', 'writer']);
  assert.equal(authorsOf(feature.root, { 'file:src/PayForm.tsx': { own: 'older', deps: {} } }), null);
});

test('damaged lines in the event log are skipped', (t) => {
  const feature = setup(t);
  logArtifact(feature, 'screens.json', 'writer');
  const file = path.join(feature.root, '.ux-superpowers/events', eventFiles(feature)[0]);
  fs.appendFileSync(file, '{"type":"artifact.rev');
  fs.appendFileSync(file, '\nnull\n{}\n');
  feature.addNodes('design.json', [makeNode('CMP-new-aaaa')]);
  logArtifact(feature, 'design.json', 'designer');
  assert.deepEqual(authorsOf(feature.root, { 'CMP-new-aaaa': ownOf(feature, 'CMP-new-aaaa') }), ['designer']);
});

test('a typed decision is logged with its session', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  const { file } = approve(feature, code, { sessionId: 's-1' });
  const event = JSON.parse(feature.read(`.ux-superpowers/events/${eventFiles(feature)[0]}`));
  assert.equal(event.type, 'approval.recorded');
  assert.equal(event.subject, file);
  assert.equal(event.actor.type, 'human');
  assert.deepEqual(event.data, { decision: 'approve', checkpoint: 'structure', request: code, session: 's-1' });
});
