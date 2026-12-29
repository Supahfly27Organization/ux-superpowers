'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lint } = require('../scripts/lib/lint.cjs');
const { makeFeature } = require('./helpers.cjs');

const REPO = path.join(__dirname, '..');
const step = (id, kind, next = [], more = {}) => ({ id, kind, text: `Text of ${id}`, next, ...more });
/** A flow with everything: a choice, a failure and the way back from it. */
const GOOD = [
  step('open', 'start', ['how'], { screen: 'SCR-pay-aaaa' }), step('how', 'decision', ['card', 'cash']), step('card', 'action', ['paid', 'refused']),
  step('cash', 'action', ['paid']), step('refused', 'failure', ['how']), step('paid', 'end'),
];
const replace = (...steps) => GOOD.map((old) => steps.find(({ id }) => id === old.id) ?? old);

/** `found` gives what the rule says about these steps, as [severity, message]. */
function setup(t, options) {
  const f = makeFeature(options);
  t.after(f.cleanup);
  const problems = (owner = f.slug) => lint(f.root, owner).filter(({ rule }) => rule === 'flows');
  const found = (steps) => {
    f.editNode('screens.json', 'FLOW-pay-aaaa', { steps });
    return problems().map(({ severity, message }) => [severity, message]);
  };
  /** The one error that these steps give. */
  const error = (steps) => {
    const [[severity, message], ...others] = found(steps);
    assert.deepEqual([severity, others], ['error', []], message);
    return message;
  };
  return { ...f, problems, found, error };
}

test('a complete flow has no problem', (t) => {
  assert.deepEqual(setup(t).found(GOOD), []);
});

test('a step that leads nowhere and a failure without a way back are errors', (t) => {
  const f = setup(t);
  assert.match(f.error(replace(step('cash', 'action'))), /"cash" leads nowhere/);
  assert.match(f.error(replace(step('refused', 'failure'))), /"refused" .*no way back/);
  // Ending is no way back.
  assert.match(f.error(replace(step('refused', 'failure', ['paid']))), /"refused" .*no way back/);
  // Neither is a second failure, nor a step of its own that only ends.
  assert.match(f.error([...replace(step('refused', 'failure', ['call'])), step('call', 'action', ['paid'])]), /"refused" .*no way back/);
  assert.deepEqual(f.found([...replace(step('refused', 'failure', ['call'])), step('call', 'action', ['paid', 'how'])]), []);
});

test('a step that cannot be reached from the start is an error', (t) => {
  const f = setup(t);
  assert.match(f.error([...GOOD, step('help', 'action', ['paid'])]), /"help" cannot be reached/);
  assert.match(f.error(GOOD.map((one) => ({ ...one, ...(one.kind === 'start' && { kind: 'action' }) }))), /no step of the kind "start"/);
  assert.deepEqual(f.found([...GOOD, step('mail', 'start', ['how'])]), []);
});

test('steps that go round for ever are an error', (t) => {
  const f = setup(t);
  assert.match(f.error([step('open', 'start', ['wait']), step('wait', 'action', ['open'])]), /no step of the kind "end"/);
  assert.match(f.error([...replace(step('cash', 'action', ['wait'])), step('wait', 'action', ['cash'])]), /"cash", "wait".* no end/);
});

test('a step that is not complete, an unknown next step, a double ID and an unknown screen are errors', (t) => {
  const f = setup(t);
  assert.match(f.error(replace(step('cash', 'action', ['paid', 'gone']))), /"cash" .*"gone"/);
  assert.match(f.error([...GOOD, step('cash', 'action', ['paid'])]), /"cash" .*more than once/);
  for (const screen of ['SCR-none-aaaa', 'FLOW-pay-aaaa', 3]) assert.match(f.error(replace(step('cash', 'action', ['paid'], { screen }))), /"cash" .*screen/);
  for (const [bad, what] of [[{ kind: 'wait' }, /start, action, decision, failure, end/], [{ text: ' ' }, /"text"/], [{ next: 'paid' }, /"next"/], [{ next: [1] }, /"next"/]]) {
    assert.ok(f.found(replace({ ...step('cash', 'action', ['paid']), ...bad })).some(([severity, message]) => severity === 'error' && what.test(message)));
  }
  assert.match(f.error([...GOOD, { kind: 'action', text: 'Pay', next: [] }]), /Step 7 .*"id"/);
  assert.match(f.error([...GOOD, null]), /Step 7/);
  assert.match(f.error({ open: 'Pay' }), /"steps"/);
});

test('an end needs no next, and a decision with one way gets a note', (t) => {
  const f = setup(t);
  assert.deepEqual(f.found(replace({ id: 'paid', kind: 'end', text: 'Paid' })), []);
  const [[severity, message], ...others] = f.found([step('open', 'start', ['how']), step('how', 'decision', ['paid']), step('paid', 'end')]);
  assert.deepEqual([severity, others], ['note', []]);
  assert.match(message, /"how"/);
});

test('nothing follows an end', (t) => {
  const f = setup(t);
  assert.match(f.error(replace(step('paid', 'end', ['open']))), /"paid" is an end[^]*"next"/);
  assert.match(f.error(replace(step('paid', 'end', ['gone']))), /"paid" is an end/);
  // A way that goes on behind an end is no way: the step is not reached, and the failure does not come back.
  const messages = f.found([
    ...replace(step('refused', 'failure', ['paid']), step('paid', 'end', ['mail'])), step('mail', 'action', ['how']),
  ]).map(([, message]) => message);
  assert.equal(messages.length, 3, messages.join('\n'));
  for (const what of [/"paid" is an end/, /"mail" cannot be reached/, /"refused" .*no way back/]) assert.ok(messages.some((one) => what.test(one)), what);
});

test('steps written as texts stay valid, with one note for each flow that says how to write them', (t) => {
  const f = setup(t);
  for (const steps of [['Open', 'Pay'], ['Open', ...GOOD]]) {
    const [[severity, message], ...others] = f.found(steps);
    assert.deepEqual([severity, others], ['note', []]);
    for (const field of ['id', 'kind', 'text', 'next']) assert.ok(message.includes(`"${field}"`), field);
  }
  assert.deepEqual(f.found([]).map(([severity]) => severity), ['note']);
});

test('nothing is asked for where no design is signed, and a run for the shared files says nothing', (t) => {
  for (const changeType of ['bugfix', 'refactor', 'emergency', 'audit']) assert.deepEqual(setup(t, { changeType }).found(['Open']), [], changeType);
  for (const changeType of ['greenfield', 'redesign']) assert.equal(setup(t, { changeType }).found([step('a', 'action')]).length > 0, true, changeType);
  const f = setup(t);
  f.found([step('a', 'action')]);
  assert.deepEqual(f.problems('project'), []);
});

test('many steps are no problem for the rule', (t) => {
  const f = setup(t);
  const many = Array.from({ length: 20_000 }, (_, i) => step(`a${i}`, i ? 'action' : 'start', [`a${i + 1}`]));
  assert.deepEqual(f.found([...many, step('a20000', 'end')]), []);
});

test('the flows in the examples and in the texts of the skills have no problem', (t) => {
  assert.deepEqual(lint(path.join(REPO, 'examples', 'checkout'), 'checkout').filter(({ rule }) => rule === 'flows'), []);
  const f = setup(t);
  for (const file of ['skills/ux/user-flow-design/references/example.md', 'skills/orchestration/using-ux-superpowers/references/file-formats.md']) {
    const blocks = [...fs.readFileSync(path.join(REPO, file), 'utf8').replaceAll('\r\n', '\n').matchAll(/^```json\n(.*?)^```$/gms)];
    const flows = blocks.flatMap(([, block]) => JSON.parse(block).nodes ?? []).filter(({ kind }) => kind === 'FLOW');
    assert.notEqual(flows.length, 0, file);
    for (const { steps } of flows) {
      const screens = [...new Set(steps.map(({ screen }) => screen).filter(Boolean))];
      f.write(`${f.dir}/more.json`, { schema: 'ux/nodes@1', nodes: screens.map((id) => ({ id, kind: 'SCR', title: id, deps: [] })) });
      assert.deepEqual(f.found(steps), [], file);
    }
  }
});
