'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeNode } = require('./helpers.cjs');
const { FORM, DOCS, setup, check, assertReported, assertNotReported, editForm } = require('./check-helpers.cjs');

// ---- claims that a change takes away

const WAS = 'was part of the feature checkout, which this change takes away from it';
const HEADER = 'src/Header.tsx';
const rewrite = (project) => editForm(project, '<form>new</form>');
const dropFromContract = (project) => {
  project.editNode('handoff.json', 'PCMP-payform-aaaa', { files: ['src/Other.tsx'] });
  project.write('src/Other.tsx', 'x\n');
};

test('a file of a retired feature may be deleted with it, but not rewritten', (t) => {
  const rewritten = setup(t);
  rewritten.remove(rewritten.dir);
  rewrite(rewritten);
  const result = check(rewritten);
  assertReported(result, 'errors', FORM, WAS);
  // One message for it: it is not reported as unknown on top.
  assertNotReported(result, 'no feature');

  const deleted = setup(t);
  deleted.remove(deleted.dir);
  deleted.remove(FORM);
  deleted.write('src/Fresh.tsx', 'x\n');
  const gone = check(deleted);
  // A new file never was part of the feature, although its old sources would match it.
  assertNotReported(gone, WAS);
});

test('a repair that takes over does not hide that the feature is gone', (t) => {
  const project = setup(t);
  project.remove(project.dir);
  rewrite(project);
  project.addPlain('fix', 'bugfix');
  project.cover('fix', [FORM]);
  assertReported(check(project), 'errors', FORM, WAS);
});

test('a file that leaves the contract and the sources of its feature may not change with it', (t) => {
  for (const [enforcement, kind] of [['block', 'errors'], ['warn', 'warnings']]) {
    const project = setup(t, { config: { enforcement } });
    dropFromContract(project);
    project.edit('feature.json', (data) => { data.sources = []; });
    rewrite(project);
    assertReported(check(project), kind, FORM, WAS);
  }
  const untouched = setup(t);
  dropFromContract(untouched);
  assertNotReported(check(untouched), WAS);
});

test('a file that only the sources claimed may not leave them as it changes', (t) => {
  const prepare = (p) => p.write(HEADER, 'a\n');
  const narrow = (p) => p.edit('feature.json', (data) => { data.sources = [FORM]; });
  const changed = setup(t, { prepare });
  narrow(changed);
  changed.write(HEADER, 'b\n');
  assertReported(check(changed), 'errors', HEADER, WAS);

  const same = setup(t, { prepare });
  narrow(same);
  assertNotReported(check(same), WAS);
});

test('a renamed file keeps the claim of its old name, and a shared component takes a file over', (t) => {
  const renamed = setup(t);
  renamed.remove(renamed.dir);
  renamed.move(FORM, 'src/Moved.tsx');
  assertReported(check(renamed), 'errors', 'src/Moved.tsx', WAS);

  const promoted = setup(t);
  dropFromContract(promoted);
  promoted.edit('feature.json', (data) => { data.sources = []; });
  promoted.addNodes('components.json', [makeNode('PCMP-pay-aaaa', [], { files: [FORM] })], 'project');
  rewrite(promoted);
  assertNotReported(check(promoted), WAS);
});

// ---- files that are not checked

test('a UI file renamed out of ui.include is named in a warning', (t) => {
  const project = setup(t);
  project.move(FORM, 'src/PayForm.ts');
  assertReported(check(project), 'warnings', FORM, 'src/PayForm.ts', 'ui.include');

  const moved = setup(t);
  moved.move(FORM, 'src/Moved.tsx');
  assertNotReported(check(moved), 'renamed');
});

test('a changed file that a contract lists and ui.include misses is named in a warning', (t) => {
  const listed = 'src/pay.ts';
  const prepare = (p) => {
    p.write(listed, 'a\n');
    p.editNode('handoff.json', 'PCMP-payform-aaaa', { files: [FORM, listed] });
  };
  const missed = setup(t, { prepare });
  missed.write(listed, 'b\n');
  assertReported(check(missed), 'warnings', listed, 'not checked', 'ui.include');

  const matched = setup(t, { prepare, config: { enforcement: 'block', ui: { include: ['src/**'] } } });
  matched.write(listed, 'b\n');
  assertNotReported(check(matched), 'not checked');

  const gone = setup(t, { prepare });
  gone.remove(listed);
  assertNotReported(check(gone), 'not checked');
});
