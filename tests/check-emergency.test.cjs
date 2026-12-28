'use strict';

const test = require('node:test');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const { AGENT, makeFeature } = require('./helpers.cjs');
const {
  FORM, NEW_PAGE, setup, check, assertClean, assertReported, assertNotReported, editForm,
} = require('./check-helpers.cjs');

// ---- emergencies

const CONFIG = { enforcement: 'block', ui: { unknown: 'block' } };
const CHECKS = ['engineering-tests', 'frontend-review', 'ux-verification'];
const FUTURE = '2099-01-01T00:00:00Z';
const PAST = '2026-12-02T00:00:00Z';
const ASK = uxCommand('exception urgent --reason <reason> --until <date>');

const allow = (project, extra) =>
  project.decide('urgent', 'verified', { decision: 'exception', reason: 'Down', expires: FUTURE, covers: {}, ...extra });

/** A project without other work, and an emergency whose three checks passed for these files. */
function setupEmergency(t, files) {
  const project = setup(t, { config: CONFIG, make: makeFeature, prepare: (p) => p.remove(p.dir) });
  project.addPlain('urgent', 'emergency');
  for (const file of files) project.write(file, 'x\n');
  for (const name of CHECKS) project.cover('urgent', files, name);
  return project;
}

test('an emergency adds UI files only while an exception of a person is in force', (t) => {
  const pages = [NEW_PAGE, 'src/Voucher.tsx'];
  const project = setupEmergency(t, pages);
  const assertBlamed = () => {
    const result = check(project);
    for (const file of pages) assertReported(result, 'errors', file, 'the emergency "urgent" adds a UI file', 'changeType', ASK);
  };
  assertBlamed();
  allow(project, { approver: AGENT });
  allow(project, { expires: PAST });
  assertBlamed();
  allow(project);
  const result = check(project);
  assertNotReported(result, 'adds a UI file');
  assertReported(result, 'warnings', NEW_PAGE, 'in no component contract');
});

test('an emergency changes approved items only while an exception of a person is in force', (t) => {
  const project = setup(t);
  project.addPlain('urgent', 'emergency', []);
  project.editNode('screens.json', 'SCR-pay-aaaa', { states: ['empty'] });
  assertReported(check(project), 'errors', 'the emergency "urgent" changes or removes the approved SCR-pay-aaaa', ASK);
  allow(project);
  assertNotReported(check(project), 'SCR-pay-aaaa');
});

test('an emergency that only edits UI files needs its three checks and no exception', (t) => {
  const project = setup(t);
  project.addPlain('urgent', 'emergency');
  editForm(project);
  for (const slug of ['checkout', 'urgent']) for (const name of CHECKS) project.cover(slug, [FORM], name);
  assertClean(check(project));
});
