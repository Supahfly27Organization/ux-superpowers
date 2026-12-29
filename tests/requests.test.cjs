'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { loadFeature } = require('../scripts/lib/artifacts.cjs');
const { coversFor, deriveFeature } = require('../scripts/lib/derive.cjs');
const { appendEvent, authorship, editLog } = require('../scripts/lib/events.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { readRecords } = require('../scripts/lib/records.cjs');
const { createRequest, decideByHuman, openRequest, pendingRequests } = require('../scripts/lib/requests.cjs');
const { authorsOf, makeFeature, makeNode } = require('./helpers.cjs');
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

test('a record that another session writes slowly is waited for', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  const request = `.ux-superpowers/requests/${code}.json`;
  const text = feature.read(request);
  approve(feature, code);
  feature.write(request, text);
  const folder = path.join(feature.root, 'docs/ux-superpowers/features/checkout/decisions');
  const [record] = fs.readdirSync(folder);
  const [there, away] = [path.join(folder, record), path.join(feature.root, 'record')];
  fs.renameSync(there, away);
  spawn(process.execPath, ['-e', 'setTimeout(() => fs.renameSync(...process.argv.slice(1)), 1500)', away, there], { stdio: 'ignore' });
  assert.match(approve(feature, code).message, /already used or unknown/);
  assert.equal(decisions(feature).length, 1);
});

test('a code that was used without a record says that nothing was recorded', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  // What a crash between the claim and the record leaves behind.
  feature.write(`.ux-superpowers/requests/${code}.used`, '');
  assertRefused(feature, approve(feature, code), /no decision .* found.*ux\.cjs" status checkout before you ask again.*ux\.cjs" request checkout structure/s);
  assert.deepEqual(pendingRequests(feature.root), []);
});

test('a used code whose request cannot be read is reported as used, not as a file error', (t) => {
  // On Windows, opening a file that another session is deleting fails with a permission error.
  const feature = setup(t);
  const { code } = createRequest(feature.root, structure);
  const file = path.join(feature.root, '.ux-superpowers/requests', code);
  fs.writeFileSync(`${file}.used`, '');
  fs.rmSync(`${file}.json`);
  fs.mkdirSync(`${file}.json`);
  assert.match(approve(feature, code).message, /already used or unknown/);
});

test('a new request never gets a code that was used before', (t) => {
  const { root, write } = setup(t);
  write('.ux-superpowers/requests/aaaaaa.used', '');
  const bytes = [Buffer.alloc(6, 0), Buffer.alloc(6, 1)];
  const { randomBytes } = crypto;
  t.mock.method(crypto, 'randomBytes', (size) => bytes.shift() ?? randomBytes(size));
  assert.equal(createRequest(root, structure).code, 'bbbbbb');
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

test('missing options are refused without an error', (t) => {
  const feature = setup(t);
  for (const options of [undefined, null, {}, { action: 'approve', now: null }]) {
    assertRefused(feature, decideByHuman(feature.root, options), /approve or reject|unknown/);
  }
  const { code } = createRequest(feature.root, structure);
  assertRefused(feature, approve(feature, code, { now: 'yesterday' }), /./);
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

/** Lets something happen right after the first look at whether the code was used. */
function afterFirstLook(t, happen) {
  const { existsSync } = fs;
  let isFirst = true;
  const mock = t.mock.method(fs, 'existsSync', (file) => {
    const answer = existsSync(file);
    if (isFirst && String(file).endsWith('.used')) {
      isFirst = false;
      happen();
    }
    return answer;
  });
  return () => {
    mock.mock.restore();
    assert.equal(isFirst, false, 'nothing happened in between');
  };
}

const lateAnswers = {
  approve: (feature, code) => approve(feature, code).message,
  reject: (feature, code) => reject(feature, code, { reason: 'no' }).message,
  show: ({ root }, code) => {
    try {
      return `shown: ${openRequest(root, code).code}`;
    } catch (error) {
      return error.message;
    }
  },
};

for (const [name, answer] of Object.entries(lateAnswers)) {
  test(`a code that another session uses during the checks is called used: ${name}`, (t) => {
    for (const decision of [approve, reject]) {
      const feature = setup(t);
      const { code } = createRequest(feature.root, structure);
      let other;
      const restore = afterFirstLook(t, () => { other = decision(feature, code, { reason: 'first' }); });
      const message = answer(feature, code);
      restore();
      assert.equal(other.ok, true, other.message);
      assert.match(message, /already used or unknown/);
      assert.equal(decisions(feature).length, 1);
    }
  });

  test(`a change during the checks keeps its own message while the code is not used: ${name}`, (t) => {
    const feature = setup(t);
    const { code } = createRequest(feature.root, structure);
    const restore = afterFirstLook(t, () => feature.find());
    const message = answer(feature, code);
    restore();
    assert.match(message, /changed since this request.*FND-focus-aaaa/s);
    assert.equal(decisions(feature).length, 0);
  });
}

// ---- A code is bound to what the person was shown

const designs = {
  approve: { feature: 'checkout', checkpoint: 'design', kind: 'approve' },
  waive: { feature: 'checkout', checkpoint: 'design', kind: 'waive', reason: 'demo', until: waiver.until },
};

test('a code does not work after a new critical finding, for any kind of request', (t) => {
  for (const request of [designs.approve, designs.waive, structure, { ...waiver, checkpoint: 'verified' }]) {
    const feature = setup(t);
    const { code } = createRequest(feature.root, request);
    feature.find({ evidence: 'The total is hidden' });
    assertRefused(feature, approve(feature, code), /changed since this request.*(FND-focus-aaaa|total is hidden)/s);
    assertRefused(feature, reject(feature, code, { reason: 'no' }), /changed since this request/);
    assert.deepEqual(pendingRequests(feature.root), []);
  }
  const emergency = setup(t, { changeType: 'emergency' });
  const { code } = createRequest(emergency.root, exception);
  emergency.find();
  assertRefused(emergency, approve(emergency, code), /changed since this request/);
});

test('a code does not work after a check failed or a need was met', (t) => {
  const failed = setup(t);
  failed.prove('ux-critique');
  const waive = createRequest(failed.root, designs.waive).code;
  failed.prove('ux-critique', { verdict: 'fail' });
  assertRefused(failed, approve(failed, waive), /changed since this request.*ux-critique result is "fail"/s);

  const met = setup(t);
  const { code } = createRequest(met.root, designs.approve);
  met.prove('ux-critique');
  assertRefused(met, approve(met, code), /changed since this request.*ux-critique/s);
});

test('a waiver or an exception of verified is bound to the component files at the request', (t) => {
  const feature = setup(t);
  const { code } = createRequest(feature.root, { ...waiver, checkpoint: 'verified' });
  feature.write('src/PayForm.tsx', 'changed\n');
  assertRefused(feature, approve(feature, code), /changed since this request/);

  const emergency = setup(t, { changeType: 'emergency' });
  const other = createRequest(emergency.root, exception).code;
  emergency.write('src/PayForm.tsx', 'changed\n');
  assertRefused(emergency, approve(emergency, other), /changed since this request/);
});

test('a minor finding or another feature does not matter', (t) => {
  const feature = setup(t);
  feature.addFeature('refunds');
  const { code } = createRequest(feature.root, designs.approve);
  feature.find({ severity: 'minor' });
  feature.find({ feature: 'refunds' }, 'refunds');
  assert.equal(approve(feature, code).ok, true);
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

test('a reason that is a whole sentence does not end with two full stops', (t) => {
  for (const [reason, shown] of [['Too many steps.', 'Too many steps.'], ['Too many steps', 'Too many steps.'], ['Why so many?', 'Why so many?']]) {
    const feature = setup(t);
    const { message } = reject(feature, createRequest(feature.root, structure).code, { reason });
    assert.ok(message.includes(`Reason: ${shown} The checkpoint is now rejected.`), message);
  }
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

test('a rejection counts as overridden by the same rule as in the status', (t) => {
  // Only the screen was rejected, and the component it uses belongs to a later checkpoint.
  const feature = setup(t);
  feature.editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa', 'CMP-new-aaaa'] });
  feature.addNodes('design.json', [makeNode('CMP-new-aaaa')]);
  const { 'SCR-pay-aaaa': screen } = coversFor(feature.root, 'checkout', 'structure');
  feature.decide('checkout', 'structure', { decision: 'reject', reason: 'Too long', covers: { 'SCR-pay-aaaa': screen } });
  feature.editNode('design.json', 'CMP-new-aaaa', { title: 'Newer' });
  assert.equal(deriveFeature(feature.root, 'checkout').nodes['SCR-pay-aaaa'], 'rejected');
  approve(feature, createRequest(feature.root, structure).code);
  assert.notEqual(deriveFeature(feature.root, 'checkout').nodes['SCR-pay-aaaa'], 'rejected');
});

test('after a rejection and a rework that left the screen as it was, the first approval is enough', (t) => {
  const feature = setup(t);
  const { root, dir } = feature;
  feature.addNodes('design.json', [makeNode('CMP-new-aaaa')]);
  feature.editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa', 'CMP-button-aaaa', 'CMP-new-aaaa'] });
  feature.decide('project', 'foundation');
  reject(feature, createRequest(root, structure).code, { reason: 'Too many steps' });
  const [rejection] = decisions(feature);

  feature.write(`${dir}/brief.md`, '# Brief\n\nFewer steps\n');
  feature.editNode('requirements.json', 'REQ-pay-aaaa', { title: 'Pay in one step' });
  feature.editNode('requirements.json', 'US-pay-aaaa', { title: 'Pay in one step' });
  feature.editNode('design.json', 'CMP-new-aaaa', { title: 'One step form' });
  const { nodes } = deriveFeature(root, 'checkout');
  assert.deepEqual([nodes['US-pay-aaaa'], nodes['SCR-pay-aaaa']], ['changed', 'rejected']);

  const result = approve(feature, createRequest(root, structure).code);
  assert.equal(result.ok, true, result.message);
  const approval = decisions(feature).find(({ data }) => data.decision === 'approve');
  assert.deepEqual(approval.data.supersedes, [rejection.file]);
  const { status, needs } = deriveFeature(root, 'checkout').checkpoints.structure;
  assert.deepEqual([status, needs], ['passed', []]);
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
  feature.passUpTo('structure');
  feature.edit('design.json', (data) => { data.nodes = []; });
  assert.throws(() => createRequest(feature.root, designs.approve), /nothing to approve/);
  assert.equal(approve(feature, createRequest(feature.root, designs.waive).code).ok, true);
});

test('a waiver of an empty checkpoint counts until something is added', (t) => {
  const feature = setup(t);
  feature.passUpTo('structure');
  feature.edit('design.json', (data) => { data.nodes = []; });
  approve(feature, createRequest(feature.root, designs.waive).code);
  assert.equal(deriveFeature(feature.root, 'checkout').checkpoints.design.status, 'waived');
  feature.addNodes('design.json', [makeNode('CMP-new-aaaa')]);
  assert.notEqual(deriveFeature(feature.root, 'checkout').checkpoints.design.status, 'waived');
});

test('verified cannot be waived when there is nothing that the waiver could be bound to', (t) => {
  const feature = setup(t, { changeType: 'bugfix' });
  feature.edit('handoff.json', (data) => { data.nodes = []; });
  const ask = () => createRequest(feature.root, { ...waiver, checkpoint: 'verified' });
  assert.throws(ask, /evidence checkout.*emergency/s);
  feature.edit('feature.json', (data) => { data.changeType = 'emergency'; });
  assert.throws(ask, /exception checkout/);
  assert.equal(approve(feature, createRequest(feature.root, exception).code).ok, true);
});

test('a waiver that would not count is not requested, and the message names the files to repair', (t) => {
  for (const folder of ['decisions', 'evidence', 'findings']) {
    const feature = setup(t);
    const { code } = createRequest(feature.root, waiver);
    const files = [1, 2].map((n) => `${feature.dir}/${folder}/m${n}-000000000000.json`);
    for (const file of files) feature.write(file, '{');
    const named = new RegExp(files.join('.*'), 's');
    assert.throws(() => createRequest(feature.root, waiver), named);
    const refused = approve(feature, code);
    assert.equal(refused.ok, false);
    assert.match(refused.message, named);
    // An approval does not depend on them, and an exception holds whatever the records say.
    assert.ok(createRequest(feature.root, structure).code);
  }
  const twice = setup(t);
  twice.addNodes('handoff.json', [makeNode('CMP-payform-aaaa')]);
  assert.throws(() => createRequest(twice.root, { ...waiver, checkpoint: 'design' }), /CMP-payform-aaaa is defined more than once/);
});

test('a waiver is not requested while a critical finding is dated in the future', (t) => {
  // Such a finding is later than any decision made before that time, so it would end the waiver at once.
  const { root, find } = setup(t);
  const at = later(5).toISOString();
  const { code } = createRequest(root, waiver);
  find({ at });
  find({ status: 'fixed', at: later(6).toISOString() });
  const named = new RegExp(`FND-focus-aaaa is dated ${at}`);
  assert.throws(() => createRequest(root, waiver), named);
  assert.match(decideByHuman(root, { code, action: 'approve' }).message, named);
  assert.ok(createRequest(root, structure).code);
  assert.ok(createRequest(root, { ...waiver, now: later(7) }).code);
});

test('the code of a renewed waiver still works after the end of the old waiver', (t) => {
  const { root, decide, find, passUpTo } = setup(t);
  passUpTo('foundation');
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: later(1).toISOString() });
  find();
  const hasNote = (now) => deriveFeature(root, 'checkout', { now }).checkpoints.structure.missing
    .some((text) => text.includes('waiver of structure does not count'));
  assert.deepEqual([hasNote(new Date()), hasNote(later(2))], [true, false]);
  const { code } = createRequest(root, waiver);
  assert.equal(decideByHuman(root, { code, action: 'approve', now: later(2) }).ok, true);
});

test('only the exact name of a feature is accepted', (t) => {
  const { root } = setup(t);
  assert.throws(() => createRequest(root, { ...structure, feature: 'Checkout' }), /"Checkout".*exact name: checkout/s);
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
/** What is in the log that holds the edits of the file, or all other events when there is no file. */
const logOf = ({ root }, rel) =>
  fs.readFileSync(rel ? editLog(root, rel) : path.join(root, '.ux-superpowers/events/other.jsonl'), 'utf8');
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
  appendEvent(feature.root, wrote('a.json', 'a-1', { sha256: 'y' }));
  const text = logOf(feature, 'a.json');
  assert.match(text, /^\n\{.*\}\n\n\{.*\}\n$/);
  const event = JSON.parse(text.split('\n')[1]);
  assert.ok(Date.parse(event.at));
  assert.equal(event.subject, 'a.json');
  assert.equal(feature.read('.ux-superpowers/.gitignore').trim(), '*');
});

test('a node belongs to everyone who changed it, not to whoever changed another node of its file', (t) => {
  const feature = setup(t);
  logArtifact(feature, 'screens.json', 'writer');
  feature.editNode('screens.json', 'FLOW-pay-aaaa', { title: 'New' });
  logArtifact(feature, 'screens.json', 'editor');
  assert.deepEqual(authorsOf(feature.root, { 'SCR-pay-aaaa': ownOf(feature, 'SCR-pay-aaaa') }), ['writer']);
  assert.deepEqual(authorsOf(feature.root, { 'FLOW-pay-aaaa': ownOf(feature, 'FLOW-pay-aaaa') }), ['editor', 'writer']);
  // The form that decisions use.
  const { 'SCR-pay-aaaa': covered } = coversFor(feature.root, 'checkout', 'structure');
  assert.deepEqual(authorsOf(feature.root, { 'SCR-pay-aaaa': covered }), ['writer']);
});

test('putting an earlier version back makes someone an author too', (t) => {
  const feature = setup(t);
  for (const [title, id] of [['One', 'a-1'], ['Two', 'b-2'], ['One', 'c-3']]) {
    feature.editNode('screens.json', 'SCR-pay-aaaa', { title });
    logArtifact(feature, 'screens.json', id);
  }
  assert.deepEqual(authorsOf(feature.root, { 'SCR-pay-aaaa': ownOf(feature, 'SCR-pay-aaaa') }), ['a-1', 'b-2', 'c-3']);
});

test('an event without an actor ID is an unknown author, and one agent counts once', (t) => {
  const feature = setup(t);
  const covers = { 'file:src/PayForm.tsx': shaOf(feature, 'src/PayForm.tsx') };
  for (const id of ['a1B2', 'agent:a1b2', ' A1B2 ']) logFile(feature, 'src/PayForm.tsx', id);
  assert.deepEqual(authorsOf(feature.root, covers), ['a1B2']);
  for (const id of ['', ' ', undefined]) {
    logFile(feature, 'src/PayForm.tsx', id);
    assert.equal(authorsOf(feature.root, covers), null);
  }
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

test('the authors of wireframe, prototype and component files count', (t) => {
  const feature = setup(t);
  feature.write('wireframes/pay.html', '<p>Pay</p>\n');
  feature.addNodes('screens.json', [makeNode('WIRE-pay-aaaa', ['SCR-pay-aaaa'], { files: ['wireframes/pay.html'] })]);
  for (const [name, id, file] of [
    ['screens.json', 'WIRE-pay-aaaa', 'wireframes/pay.html'], ['design.json', 'PROTO-pay-aaaa', 'prototype/pay.html'],
    ['handoff.json', 'PCMP-payform-aaaa', 'src/PayForm.tsx'],
  ]) {
    logArtifact(feature, name, 'planner');
    const covers = { [id]: ownOf(feature, id) };
    assert.equal(authorsOf(feature.root, covers), null);
    logFile(feature, file, 'builder');
    assert.deepEqual(authorsOf(feature.root, covers), ['builder', 'planner']);
  }
  feature.write('src/PayForm.tsx', 'changed\n');
  const covers = { 'PCMP-payform-aaaa': ownOf(feature, 'PCMP-payform-aaaa') };
  assert.equal(authorsOf(feature.root, covers), null);
  const { authors, unknown } = authorship(feature.root, covers);
  assert.deepEqual(authors, ['builder', 'planner']);
  assert.ok(unknown.length);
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
  logArtifact(feature, 'design.json', 'writer');
  const file = editLog(feature.root, `${feature.dir}/design.json`);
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
  const event = JSON.parse(logOf(feature));
  assert.equal(event.type, 'approval.recorded');
  assert.equal(event.subject, file);
  assert.equal(event.actor.type, 'human');
  assert.deepEqual(event.data, { decision: 'approve', checkpoint: 'structure', request: code, session: 's-1' });
});

test('the brief of a new product is requested and signed on its own', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  const { code, covers } = createRequest(feature.root, { ...structure, checkpoint: 'brief' });
  assert.deepEqual(Object.keys(covers), ['DOC-brief-aaaa']);
  assert.equal(approve(feature, code).ok, true);
  assert.equal(deriveFeature(feature.root, 'checkout').checkpoints.brief.status, 'passed');
});

test('a rejected brief of a new product is overridden by a later request', (t) => {
  const feature = setup(t, { changeType: 'greenfield' });
  const ask = () => createRequest(feature.root, { ...structure, checkpoint: 'brief' }).code;
  const status = () => deriveFeature(feature.root, 'checkout').checkpoints.brief.status;
  assert.equal(reject(feature, ask(), { reason: 'Too vague' }).ok, true);
  assert.equal(status(), 'rejected');
  assert.equal(approve(feature, ask()).ok, true);
  assert.equal(status(), 'passed');
});

test('work without a signature for the brief is sent to structure, or told that there is nothing to sign', (t) => {
  const ask = (changeType, more) => {
    const { root } = setup(t, { changeType });
    return () => createRequest(root, { ...structure, checkpoint: 'brief', ...more });
  };
  for (const changeType of ['feature', 'redesign']) {
    assert.throws(ask(changeType), { exitCode: 1, message: /brief is signed with structure.*request checkout structure/ });
  }
  assert.throws(ask('feature', { ...waiver, checkpoint: 'brief' }), { exitCode: 1, message: /waive checkout structure/ });
  assert.throws(ask('bugfix'), { exitCode: 1, message: /nothing to sign there/ });
});

const setType = ({ edit }, type) => edit('feature.json', (data) => { data.changeType = type; });

test('a request after a change of the type names the earlier rejection and overrides it', (t) => {
  for (const [from, first, to, second] of [
    ['greenfield', 'brief', 'feature', 'structure'], ['feature', 'structure', 'greenfield', 'brief'],
  ]) {
    const feature = setup(t, { changeType: from });
    const ask = (checkpoint) => createRequest(feature.root, { ...structure, checkpoint }).code;
    const { file } = reject(feature, ask(first), { reason: 'Too vague' });
    setType(feature, to);
    const code = ask(second);
    assert.deepEqual(openRequest(feature.root, code).supersedes, [path.basename(file)]);
    assert.match(approve(feature, code).message, /overrides 1 earlier rejection/);
    assert.equal(deriveFeature(feature.root, 'checkout').nodes['DOC-brief-aaaa'], 'approved');
  }
});

test('a waiver records the type of work, and its code ends when that changes', (t) => {
  const feature = setup(t);
  const typesOf = (owner) => decisions(feature, owner).map(({ data }) => data.changeType);
  assert.equal(approve(feature, createRequest(feature.root, waiver).code).ok, true);
  assert.deepEqual(typesOf(), ['feature']);
  assert.equal(deriveFeature(feature.root, 'checkout').checkpoints.structure.status, 'waived');
  const shared = createRequest(feature.root, { ...waiver, feature: 'project', checkpoint: 'foundation' });
  assert.equal(approve(feature, shared.code).ok, true);
  assert.deepEqual(typesOf('project'), ['project']);

  // Nothing else that the person was shown differs between these two types.
  const other = setup(t);
  const { code } = createRequest(other.root, designs.waive);
  setType(other, 'redesign');
  assertRefused(other, approve(other, code), /type of checkout changed from feature to redesign.*waive checkout design/s);
  assert.deepEqual(pendingRequests(other.root), []);
});
