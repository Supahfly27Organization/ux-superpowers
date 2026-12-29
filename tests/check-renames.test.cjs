'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeNode, nodesFile } = require('./helpers.cjs');
const {
  FORM, setup, check, assertClean, assertReported, assertNotReported, editForm, reverify,
} = require('./check-helpers.cjs');

// ---- renames and what was approved before

/** An approved feature "checkout" on main; the change adds a repair without sources. */
function setupRepair(t, type = 'bugfix', options) {
  const project = setup(t, options);
  project.addPlain('fix', type, []);
  return project;
}

test('a repair may move an approved artifact that stays as it is, and edit what was never approved', (t) => {
  const project = setupRepair(t, 'refactor', { prepare: (p) => p.write(`${p.dir}/notes.json`, nodesFile(makeNode('FLOW-n-aaaa'))) });
  project.move(`${project.dir}/screens.json`, `${project.dir}/pages.json`);
  project.write(`${project.dir}/notes.json`, nodesFile(makeNode('FLOW-n-aaaa', [], { states: ['x'] })));
  project.write('README.md', 'x\n');
  assertNotReported(check(project), 'changeType');
});

test('a repair may rename a file that no designed work claims', (t) => {
  const project = setup(t, { prepare: (p) => p.write('lib/Old.tsx', 'export const Old = 1;\n') });
  project.addPlain('tidy', 'refactor', ['lib/**']);
  project.move('lib/Old.tsx', 'lib/New.tsx');
  project.cover('tidy', ['lib/New.tsx']);
  assertNotReported(check(project), 'changeType');
});

for (const content of ['{\n  "boards": [1, 2]\n}\n', '{\n  "nodes": [{ "id": 1 }]\n}\n', '{\n  "documents": []\n}\n']) {
  test(`a renamed prototype is not an edit when it also lists the data file ${JSON.stringify(JSON.parse(content))}`, (t) => {
    const [page, moved, data] = ['prototype/pay.html', 'prototype/new/pay.html', 'docs/ux-superpowers/features/checkout/design-requests/1/revisions/1/files/canvas.json'];
    const project = setupRepair(t, 'refactor', {
      prepare: (p) => {
        p.write(data, content);
        p.editNode('design.json', 'PROTO-pay-aaaa', { files: [page, data] });
        p.decide('checkout', 'design');
      },
    });
    project.move(page, moved);
    project.editNode('design.json', 'PROTO-pay-aaaa', { files: [moved, data] });
    assertNotReported(check(project), 'changeType');
  });
}

test('a renamed component is not an edit, also before its handoff is approved again', (t) => {
  const moved = 'src/pay/PayForm.tsx';
  const project = setupRepair(t, 'refactor', { config: { enforcement: 'warn' } });
  project.move(FORM, moved);
  project.editNode('handoff.json', 'PCMP-payform-aaaa', { files: [moved] });
  const result = check(project);
  assert.deepEqual(result.errors, []);
  assertReported(result, 'warnings', moved, 'not ready for code');
});

test('a node that had changed before the branch started is no approved node', (t) => {
  const edit = (project, states) => project.editNode('screens.json', 'SCR-pay-aaaa', { states });
  const project = setupRepair(t, 'bugfix', { prepare: (p) => edit(p, ['empty']) });
  edit(project, ['error']);
  assertNotReported(check(project), 'changeType');
});

test('a node that was replaced long ago is not blamed on later repairs', (t) => {
  const project = setup(t, {
    prepare: (p) => {
      p.decide('checkout', 'structure', { covers: { 'SCR-gone-aaaa': { own: 'x', deps: {} } } });
      p.decide('checkout', 'structure');
    },
  });
  project.addPlain('fix', 'bugfix', []);
  project.write(`${project.dir}/copy.md`, 'x\n');
  assertNotReported(check(project), 'changeType');
});

test('a refactor may rename a component', (t) => {
  const moved = 'src/pay/PayForm.tsx';
  const rename = (project) => {
    project.move(FORM, moved);
    project.editNode('handoff.json', 'PCMP-payform-aaaa', { files: [moved] });
    project.decide('checkout', 'handoff');
    reverify(project);
  };
  const project = setupRepair(t, 'refactor', { config: { enforcement: 'warn', ui: { unknown: 'block' } } });
  rename(project);
  project.cover('fix', [moved]);
  assertClean(check(project));

  const changed = setupRepair(t, 'refactor');
  rename(changed);
  changed.editNode('handoff.json', 'PCMP-payform-aaaa', { variants: ['wide'] });
  assertReported(check(changed), 'errors', 'PCMP-payform-aaaa', 'changeType');
});

test('with enforcement off only record problems and warnings about the rules are reported', (t) => {
  const config = { enforcement: 'off', ui: { unknown: 'block' }, approvals: { releaseAssurance: 'external-verified' } };
  const project = setupRepair(t, 'bugfix', { config });
  editForm(project);
  project.write('pages/About.tsx', 'x\n');
  project.editNode('screens.json', 'SCR-pay-aaaa', { title: 'another' });
  assertClean(check(project));
});
