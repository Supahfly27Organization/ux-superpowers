'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeNode, nodesFile, assertGrowsInProportion } = require('./helpers.cjs');
const { LATER, setup, approved } = require('./derive-helpers.cjs');

// ---- What an approval would not settle

/** The needs about nodes at a checkpoint, as a map from ID to {kind, waitsFor}. */
const waiting = (checkpoint) => Object.fromEntries(checkpoint.needs
  .filter((need) => need.waitsFor)
  .map(({ id, kind, waitsFor }) => [id, { kind, waitsFor }]));

test('waitsFor names an outside cause, directly and behind an item of the same checkpoint', (t) => {
  const { checkpoint, decide, addNodes, editNode } = setup(t);
  addNodes('screens.json', [makeNode('SCR-next-aaaa', ['SCR-pay-aaaa'])]);
  editNode('screens.json', 'FLOW-pay-aaaa', { deps: ['US-pay-aaaa', 'CMP-button-aaaa', 'TOK-color-aaaa'] });
  let nodes = waiting(checkpoint('structure'));
  assert.deepEqual(nodes['SCR-pay-aaaa'], { kind: 'draft', waitsFor: ['CMP-button-aaaa', 'TOK-color-aaaa'] });
  assert.deepEqual(nodes['SCR-next-aaaa'], { kind: 'draft', waitsFor: ['CMP-button-aaaa', 'TOK-color-aaaa'] });
  assert.deepEqual(nodes['REQ-pay-aaaa'], { kind: 'signature', waitsFor: [] });
  decide('checkout', 'structure');
  nodes = waiting(checkpoint('structure'));
  assert.deepEqual(nodes['SCR-next-aaaa'], { kind: 'held', waitsFor: ['CMP-button-aaaa', 'TOK-color-aaaa'] });
  decide('project', 'foundation');
  assert.equal(checkpoint('structure').status, 'passed');
});

test('waitsFor is empty when only items of the same checkpoint hold a node', (t) => {
  const { checkpoint, editNode } = approved(t);
  editNode('screens.json', 'FLOW-pay-aaaa', { title: 'Changed' });
  assert.deepEqual(waiting(checkpoint('structure')), {
    'FLOW-pay-aaaa': { kind: 'changed', waitsFor: [] },
    'SCR-pay-aaaa': { kind: 'suspect', waitsFor: [] },
  });
  assert.deepEqual(waiting(checkpoint('design'))['PROTO-pay-aaaa'], { kind: 'held', waitsFor: ['SCR-pay-aaaa'] });
  editNode('screens.json', 'FLOW-pay-aaaa', { title: 'FLOW-pay-aaaa' });
  editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'], { kind: 'held', waitsFor: [] });
});

test('waitsFor names a missing dependency, also of an item in between', (t) => {
  const { checkpoint, removeNode } = approved(t);
  removeNode('requirements.json', 'US-pay-aaaa');
  const nodes = waiting(checkpoint('structure'));
  assert.deepEqual(nodes['FLOW-pay-aaaa'], { kind: 'suspect', waitsFor: ['US-pay-aaaa'] });
  assert.deepEqual(nodes['SCR-pay-aaaa'], { kind: 'held', waitsFor: ['US-pay-aaaa'] });
});

test('waitsFor names the members of a cycle, for them and for what depends on them', (t) => {
  const { checkpoint, editNode, decide } = setup(t);
  decide('project', 'foundation');
  editNode('requirements.json', 'REQ-pay-aaaa', { deps: ['US-pay-aaaa'] });
  const cycle = ['REQ-pay-aaaa', 'US-pay-aaaa'];
  for (const kind of ['draft', 'held']) {
    const nodes = waiting(checkpoint('structure'));
    for (const id of [...cycle, 'FLOW-pay-aaaa', 'SCR-pay-aaaa']) assert.deepEqual(nodes[id], { kind, waitsFor: cycle }, id);
    assert.deepEqual(nodes['DOC-brief-aaaa']?.waitsFor ?? [], []);
    decide('checkout', 'structure');
  }
});

test('waitsFor of a rejected item is empty unless something outside is open too', (t) => {
  const { checkpoint, decide, editNode } = approved(t);
  decide('checkout', 'structure', { decision: 'reject', reason: 'No' });
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'], { kind: 'rejected', waitsFor: [] });
  // A token that nothing but the button uses: the content and dependencies of the screen stay the same.
  editNode('tokens.json', 'TOK-color-aaaa', { title: 'Changed' }, 'project');
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'], { kind: 'rejected', waitsFor: ['CMP-button-aaaa'] });
});

test('waitsFor names a node that no checkpoint covers and a duplicate', (t) => {
  const { checkpoint, addNodes, decide, write, dir } = setup(t);
  decide('project', 'foundation');
  addNodes('components.json', [makeNode('SCR-stray-aaaa')], 'project');
  addNodes('screens.json', [makeNode('SCR-a-aaaa', ['SCR-stray-aaaa']), makeNode('SCR-b-aaaa', ['FLOW-pay-aaaa'])]);
  write(`${dir}/zz.json`, nodesFile(makeNode('FLOW-pay-aaaa')));
  const nodes = waiting(checkpoint('structure'));
  assert.deepEqual(nodes['SCR-a-aaaa'].waitsFor, ['SCR-stray-aaaa']);
  assert.deepEqual(nodes['SCR-b-aaaa'].waitsFor, ['FLOW-pay-aaaa']);
});

test('waitsFor leaves out waived nodes and later checkpoints, but looks behind them', (t) => {
  const { checkpoint, decide, editNode } = setup(t);
  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  assert.deepEqual(waiting(checkpoint('design'))['PROTO-pay-aaaa'].waitsFor, ['CMP-button-aaaa']);
  editNode('design.json', 'CMP-payform-aaaa', { deps: ['TOK-color-aaaa'] });
  editNode('screens.json', 'SCR-pay-aaaa', { deps: ['CMP-payform-aaaa'] });
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'].waitsFor, ['TOK-color-aaaa']);
});

test('needs that are not about a node have no waitsFor', (t) => {
  const { checkpoint, find } = setup(t);
  find();
  const { needs } = checkpoint('design');
  const NODE_KINDS = ['signature', 'draft', 'changed', 'suspect', 'held', 'rejected'];
  for (const need of needs) assert.equal('waitsFor' in need, NODE_KINDS.includes(need.kind), need.kind);
  assert.ok(needs.some((need) => need.waitsFor) && needs.some((need) => !need.waitsFor));
});

test('a very large cycle or fan of open dependencies does not make derive throw or crawl', async (t) => {
  /** Derives a feature with a cycle of `size` items and as many that hang on it. */
  const openItems = (size) => {
    const { derive, write, dir } = setup(t);
    const ids = Array.from({ length: size }, (_, i) => `US-n${i}-aaaa`);
    const cycle = ids.map((id, i) => makeNode(id, [ids.at(i - 1)]));
    const tail = ids.map((id, i) => makeNode(id.replace('US-n', 'US-t'), [i ? ids[i - 1].replace('US-n', 'US-t') : ids[0]]));
    write(`${dir}/loop.json`, nodesFile(...cycle, ...tail));
    return () => {
      const { needs } = derive().checkpoints.structure;
      const open = needs.filter((need) => /^US-[nt]/.test(need.id));
      assert.equal(open.length, 2 * size);
      assert.ok(open.every((need) => need.waitsFor.length > 0));
    };
  };
  openItems(5_000)(); // Deep enough that a search by recursion would run out of stack.
  await assertGrowsInProportion(t, 'a cycle and a tail of 1,000 items each', openItems(1_000), openItems(2_000), 1_300);
});

test('a missing dependency of a later checkpoint does not concern an earlier item', (t) => {
  const { checkpoint, decide, editNode } = setup(t);
  decide('project', 'foundation');
  editNode('design.json', 'CMP-payform-aaaa', { deps: ['TOK-none-aaaa'] });
  editNode('screens.json', 'SCR-pay-aaaa', { deps: ['FLOW-pay-aaaa', 'CMP-payform-aaaa'] });
  assert.deepEqual(waiting(checkpoint('structure'))['SCR-pay-aaaa'], { kind: 'signature', waitsFor: [] });
  assert.deepEqual(waiting(checkpoint('design'))['CMP-payform-aaaa'], { kind: 'draft', waitsFor: ['TOK-none-aaaa'] });
});

test('waitsFor names at most 100 causes', (t) => {
  const { checkpoint, addNodes } = setup(t);
  const ids = Array.from({ length: 150 }, (_, i) => `TOK-n${i}-aaaa`);
  addNodes('tokens.json', ids.map((id) => makeNode(id)), 'project');
  addNodes('screens.json', [makeNode('SCR-fan-aaaa', ids)]);
  assert.equal(waiting(checkpoint('structure'))['SCR-fan-aaaa'].waitsFor.length, 100);
});
