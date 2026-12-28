'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeNode } = require('./helpers.cjs');
const { FORM, setup, check, assertReported, assertNotReported } = require('./check-helpers.cjs');

// ---- approved nodes and the files of the merge base

const editScreen = (project) => project.editNode('screens.json', 'SCR-pay-aaaa', { states: ['empty'] });

function setupRepair(t, options) {
  const project = setup(t, options);
  project.addPlain('fix', 'bugfix', []);
  return project;
}

test('a copy of an approved node elsewhere does not hide an edit of the original', (t) => {
  for (const folder of ['docs/ux-superpowers/features/fix', 'docs/ux-superpowers/features/checkout']) {
    const project = setupRepair(t);
    project.write(`${folder}/a-copy.json`, project.readText(`${project.dir}/screens.json`));
    editScreen(project);
    assertReported(check(project), 'errors', 'SCR-pay-aaaa', 'changeType');
  }
  const copied = setupRepair(t);
  copied.write('docs/ux-superpowers/features/fix/a-copy.json', copied.readText(`${copied.dir}/screens.json`));
  assertNotReported(check(copied), 'changeType');
});

test('odd lists in a file at the merge base do not stop a change with a rename', (t) => {
  const odd = [{ nodes: 5 }, { nodes: {} }, { documents: 'x' }, { nodes: [null, { files: 5 }] }];
  const project = setup(t, {
    prepare: (p) => odd.forEach((data, i) => p.write(`${p.dir}/odd-${i}.json`, data)),
  });
  odd.forEach((data, i) => project.remove(`${project.dir}/odd-${i}.json`));
  project.move(FORM, 'src/Moved.tsx');
  assert.ok(check(project).errors.every((line) => !line.includes('odd-')));
});

test('a foundation change that was approved again is not blamed on a repair', (t) => {
  const recolor = (project) => project.editNode('tokens.json', 'TOK-color-aaaa', { value: 'red' }, 'project');
  const approved = setupRepair(t);
  recolor(approved);
  approved.decide('project', 'foundation');
  assertNotReported(check(approved), 'changeType');

  const unapproved = setupRepair(t);
  recolor(unapproved);
  assertReported(check(unapproved), 'errors', 'TOK-color-aaaa', 'changeType');

  const removed = setupRepair(t, {
    prepare: (p) => {
      p.addNodes('components.json', [makeNode('CMP-old-aaaa')], 'project');
      p.decide('project', 'foundation');
    },
  });
  removed.removeNode('components.json', 'CMP-old-aaaa', 'project');
  removed.decide('project', 'foundation');
  assertNotReported(check(removed), 'changeType');
});

test('a removed foundation node is blamed until the foundation is approved again', (t) => {
  const project = setupRepair(t, {
    prepare: (p) => {
      p.addNodes('components.json', [makeNode('CMP-old-aaaa')], 'project');
      p.decide('project', 'foundation');
    },
  });
  project.removeNode('components.json', 'CMP-old-aaaa', 'project');
  project.decide('project', 'foundation', { decision: 'reject', reason: 'keep it' });
  assertReported(check(project), 'errors', 'CMP-old-aaaa', 'changeType');
});

test('an approved node that moved to another level as it was, and is approved there, is not blamed', (t) => {
  const project = setupRepair(t);
  const requirements = JSON.parse(project.readText(`${project.dir}/requirements.json`));
  project.write('docs/ux-superpowers/features/other/requirements.json', requirements);
  for (const { id } of requirements.nodes) project.removeNode('requirements.json', id);
  project.addPlain('other', 'feature', []);
  assertReported(check(project), 'errors', 'approved REQ-pay-aaaa', 'changeType');
  project.decide('other', 'structure');
  assertNotReported(check(project), 'changeType');
});
