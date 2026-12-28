'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { coversFor, deriveProject } = require('../scripts/lib/derive.cjs');
const { NEED_KINDS } = require('../scripts/lib/gates.cjs');
const { makeNode, nodesFile } = require('./helpers.cjs');
const { NOW, LATER, exception, setup, approved } = require('./derive-helpers.cjs');

// ---- Needs as data

/** Each case leads to one need of the kind it is named after. */
const NEEDS = {
  signature: { id: 'SCR-pay-aaaa', at: 'structure', make: (f) => f.decide('project', 'foundation') },
  // Its own approval would not be enough: the shared button is not approved either.
  draft: { id: 'SCR-pay-aaaa', at: 'structure', make: () => {} },
  changed: {
    id: 'REQ-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.editNode('requirements.json', 'REQ-pay-aaaa', { title: 'New' }),
  },
  suspect: {
    id: 'US-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.editNode('requirements.json', 'REQ-pay-aaaa', { title: 'New' }),
  },
  held: {
    id: 'FLOW-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.editNode('requirements.json', 'REQ-pay-aaaa', { title: 'New' }),
  },
  rejected: {
    id: 'SCR-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.decide(f.slug, 'structure', { decision: 'reject', reason: 'No' }),
  },
  removed: {
    id: 'PROTO-pay-aaaa', at: 'design', passed: true,
    make: (f) => f.removeNode('design.json', 'PROTO-pay-aaaa'),
  },
  invalid: {
    id: 'docs/ux-superpowers/features/checkout/extra.json', at: 'structure', passed: true,
    make: (f) => f.write(`${f.dir}/extra.json`, '{'),
  },
  duplicate: {
    id: 'SCR-pay-aaaa', at: 'structure', passed: true,
    make: (f) => f.write(`${f.dir}/zz.json`, nodesFile(makeNode('SCR-pay-aaaa'))),
  },
  finding: { id: 'FND-focus-aaaa', at: 'design', passed: true, make: (f) => f.find() },
  check: {
    id: 'engineering-tests', at: 'verified', passed: true,
    make: (f) => f.prove('engineering-tests', { verdict: 'fail' }),
  },
  requirement: {
    id: 'REQ-lost-aaaa', at: 'structure', passed: true,
    make: (f) => f.addNodes('requirements.json', [makeNode('REQ-lost-aaaa')]),
  },
  blocked: { id: 'structure', at: 'design', make: () => {} },
};

test('the exported kinds are exactly the ones tested here', () => {
  assert.deepEqual([...NEED_KINDS].sort(), Object.keys(NEEDS).sort());
});

for (const [kind, { id, at, passed, make }] of Object.entries(NEEDS)) {
  test(`needs has the kind ${kind} with what it is about`, (t) => {
    const feature = passed ? approved(t) : setup(t);
    make(feature);
    const { needs, missing } = feature.checkpoint(at);
    const found = needs.filter((need) => need.kind === kind && need.id === id);
    assert.equal(found.length, 1, JSON.stringify(needs, null, 1));
    assert.match(found[0].message, /\w/);
    assert.deepEqual(needs.map((need) => need.message), missing);
    assert.ok(needs.every((need) => NEED_KINDS.includes(need.kind)));
  });
}

test('a need that is about nothing in particular has no id', (t) => {
  const { checkpoint, edit } = setup(t);
  edit('requirements.json', (data) => { data.nodes = []; });
  const need = checkpoint('structure').needs.find(({ message }) => /no requirement/.test(message));
  assert.deepEqual(Object.keys(need), ['kind', 'message']);
});

test('a node with a missing dependency needs more than a signature', (t) => {
  const { checkpoint, decide, addNodes } = setup(t);
  decide('project', 'foundation');
  addNodes('screens.json', [makeNode('SCR-new-aaaa', ['FLOW-none-aaaa'])]);
  const kindOf = (id) => checkpoint('structure').needs.find((need) => need.id === id && need.kind !== 'requirement').kind;
  assert.equal(kindOf('SCR-new-aaaa'), 'draft');
  assert.equal(kindOf('SCR-pay-aaaa'), 'signature');
});

test('needs stays complete under a waiver, while missing is empty', (t) => {
  const { checkpoint, addNodes, find, passUpTo, decide } = setup(t);
  passUpTo('structure');
  addNodes('design.json', [makeNode('CMP-new-aaaa')]);
  find();
  const before = checkpoint('design').needs;
  decide('checkout', 'design', { decision: 'waive', reason: 'demo', expires: LATER });
  const { status, missing, needs } = checkpoint('design');
  assert.deepEqual([status, missing], ['waived', []]);
  assert.deepEqual(needs, before);
  assert.deepEqual(new Set(needs.map((need) => need.kind)), new Set(['check', 'finding', 'signature']));
});

test('needs under a waiver names a node that is held within its own checkpoint', (t) => {
  const { derive, checkpoint, editNode, decide } = approved(t);
  editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  const before = checkpoint('structure').needs;
  assert.deepEqual(before.map(({ kind, id }) => [kind, id]),
    [['changed', 'US-pay-aaaa'], ['suspect', 'FLOW-pay-aaaa'], ['held', 'SCR-pay-aaaa']]);

  decide('checkout', 'structure', { decision: 'waive', reason: 'demo', expires: LATER });
  const { nodes, checkpoints } = derive();
  assert.deepEqual(checkpoints.structure.needs, before);
  // The waiver still lets everything through that it let through before.
  assert.deepEqual([checkpoints.structure.status, checkpoints.structure.missing], ['waived', []]);
  assert.equal(nodes['SCR-pay-aaaa'], 'approved');
  assert.deepEqual([checkpoints.design.status, checkpoints.design.needs], ['passed', []]);
});

test('a waived checkpoint that is still blocked keeps its short list of missing work', (t) => {
  const { checkpoint, addNodes, editNode, decide, passUpTo } = setup(t);
  addNodes('handoff.json', [makeNode('API-pay-aaaa'), makeNode('AC-api-aaaa', ['API-pay-aaaa']), makeNode('AC-all-aaaa', ['AC-api-aaaa'])]);
  passUpTo('verified');
  addNodes('design.json', [makeNode('CMP-new-aaaa')]);
  editNode('handoff.json', 'API-pay-aaaa', { title: 'Changed' });
  decide('checkout', 'handoff', { decision: 'waive', reason: 'demo', expires: LATER });
  const { status, missing, needs } = checkpoint('handoff');
  assert.equal(status, 'blocked');
  assert.deepEqual(needs.map(({ kind, id }) => [kind, id]),
    [['blocked', 'design'], ['changed', 'API-pay-aaaa'], ['suspect', 'AC-api-aaaa'], ['held', 'AC-all-aaaa']]);
  assert.deepEqual(missing, needs.slice(0, 3).map((need) => need.message));
});

/** Ways to leave work open, as {name: change}. A change may return the rejections that a waiver must name. */
const OPEN_WORK = {
  'nothing approved': () => {},
  'a changed story': ({ passUpTo, editNode }) => {
    passUpTo('verified');
    editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  },
  'a changed token': ({ passUpTo, editNode }) => {
    passUpTo('verified');
    editNode('tokens.json', 'TOK-color-aaaa', { title: 'Changed' }, 'project');
  },
  'a story of its own checkpoint behind a later one': ({ passUpTo, addNodes, editNode }) => {
    addNodes('design.json', [makeNode('CMP-between-aaaa', ['US-pay-aaaa'])]);
    editNode('screens.json', 'SCR-pay-aaaa', { deps: ['CMP-between-aaaa'] });
    passUpTo('verified');
    editNode('requirements.json', 'US-pay-aaaa', { title: 'Changed' });
  },
  'a rejected flow': ({ passUpTo, editNode, root, decide }) => {
    passUpTo('verified');
    editNode('screens.json', 'FLOW-pay-aaaa', { title: 'Changed' });
    const { 'FLOW-pay-aaaa': flow } = coversFor(root, 'checkout', 'structure');
    return { structure: [decide('checkout', 'structure', { decision: 'reject', reason: 'No', covers: { 'FLOW-pay-aaaa': flow } })] };
  },
  'a removed story': ({ passUpTo, removeNode }) => {
    passUpTo('verified');
    removeNode('requirements.json', 'US-pay-aaaa');
  },
  'a cycle': ({ passUpTo, editNode }) => {
    editNode('requirements.json', 'REQ-pay-aaaa', { deps: ['US-pay-aaaa'] });
    passUpTo('verified');
  },
  'a changed component with others behind it': ({ passUpTo, addNodes, editNode }) => {
    addNodes('design.json', [makeNode('CMP-form-aaaa', ['CMP-payform-aaaa']), makeNode('CMP-page-aaaa', ['CMP-form-aaaa'])]);
    addNodes('handoff.json', [makeNode('API-pay-aaaa'), makeNode('AC-api-aaaa', ['API-pay-aaaa']), makeNode('AC-all-aaaa', ['AC-api-aaaa'])]);
    passUpTo('verified');
    editNode('design.json', 'CMP-payform-aaaa', { title: 'Changed' });
    editNode('handoff.json', 'API-pay-aaaa', { title: 'Changed' });
  },
  'a stray node': ({ passUpTo, addNodes, editNode }) => {
    addNodes('components.json', [makeNode('SCR-stray-aaaa')], 'project');
    editNode('requirements.json', 'US-pay-aaaa', { deps: ['REQ-pay-aaaa', 'SCR-stray-aaaa'] });
    passUpTo('verified');
  },
  'a duplicate': ({ passUpTo, write, dir }) => {
    passUpTo('verified');
    write(`${dir}/zz.json`, nodesFile(makeNode('US-pay-aaaa')));
  },
  'a critical finding and a changed file': ({ passUpTo, find, write }) => {
    passUpTo('verified');
    find();
    write('src/PayForm.tsx', 'changed');
  },
};
/** Waivers of these do not count, which `needs` explains in one more entry. */
const REFUSED = { 'a duplicate': ['structure'] };

for (const [name, leaveOpen] of Object.entries(OPEN_WORK)) {
  test(`needs is the same with and without a waiver: ${name}`, (t) => {
    for (const waived of ['foundation', 'structure', 'design', 'handoff', 'verified']) {
      const { root, decide, derive, ...rest } = setup(t);
      const rejections = leaveOpen({ root, decide, ...rest })?.[waived];
      const owner = waived === 'foundation' ? 'project' : 'checkout';
      const look = () => (owner === 'project' ? deriveProject(root, { now: NOW }) : derive()).checkpoints[waived];
      const before = look();
      decide(owner, waived, {
        decision: 'waive', reason: 'demo', expires: LATER, ...(rejections && { supersedes: rejections }),
      });
      const { needs, status, missing } = look();
      const isNote = (need) => /^The waiver of /.test(need.message);
      assert.deepEqual(needs.filter((need) => !isNote(need)), before.needs, waived);

      const isRefused = Boolean(REFUSED[name]?.includes(waived));
      assert.equal(needs.some(isNote), isRefused, waived);
      if (isRefused || ['passed', 'blocked'].includes(before.status)) assert.equal(status, before.status, waived);
      else assert.deepEqual([status, missing], ['waived', []], waived);
    }
  });
}

test('needs is the same with and without an exception', (t) => {
  for (const [name, leaveOpen] of Object.entries(OPEN_WORK)) {
    const { decide, derive, ...rest } = setup(t, { changeType: 'emergency' });
    leaveOpen({ decide, derive, ...rest });
    const before = derive().checkpoints;
    decide('checkout', 'verified', exception);
    const { verified, ...others } = derive().checkpoints;
    assert.deepEqual(verified.needs, before.verified.needs, name);
    assert.equal(verified.status, before.verified.needs.length ? 'waived' : 'passed', name);
    assert.deepEqual({ ...others, verified: before.verified }, before, name);
  }
});

test('needs lists the owed checks under an exception', (t) => {
  const { derive, decide, prove } = setup(t, { changeType: 'emergency' });
  decide('checkout', 'verified', exception);
  prove('engineering-tests');
  const { checkpoints, owed } = derive();
  const { status, missing, needs } = checkpoints.verified;
  assert.deepEqual([status, missing], ['waived', []]);
  assert.deepEqual(needs.map(({ kind, id }) => [kind, id]), [['check', 'frontend-review'], ['check', 'ux-verification']]);
  assert.deepEqual(owed, ['frontend-review', 'ux-verification']);
});

test('the foundation has needs too', (t) => {
  const { root } = setup(t);
  const { needs } = deriveProject(root, { now: NOW }).checkpoints.foundation;
  assert.deepEqual(needs.map(({ kind, id }) => [kind, id]), [
    ['signature', 'TOK-color-aaaa'], ['signature', 'CMP-button-aaaa'], ['signature', 'DOC-frontend-architecture-root'],
  ]);
});
