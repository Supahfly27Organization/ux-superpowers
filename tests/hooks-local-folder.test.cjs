'use strict';

// A refusal does not depend on `.ux-superpowers/`: what is there may add to an answer, never prevent a refusal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadConfig } = require('../scripts/lib/config.cjs');
const { readEvents } = require('../scripts/lib/events.cjs');
const { createRequest, pendingRequests } = require('../scripts/lib/requests.cjs');
const preToolUse = require('../scripts/hooks/pre-tool-use.cjs');
const { at, beforeEdit, beforeShell, contextOf, denialOf, hook, setup, setupEdited, type } = require('./hooks-helpers.cjs');

const BLOCK = { config: { enforcement: 'block' } };
const FORM = 'src/PayForm.tsx';
const localOf = ({ root }) => path.join(root, '.ux-superpowers');

/** Puts a file where a folder of the local state belongs. */
function replaceByFile(project, rel) {
  fs.rmSync(at(project, rel), { recursive: true, force: true });
  project.write(rel, 'a file');
}

/** The answer of the hook in this process, while everything in the local folder fails with this error. */
function answerWithout(t, project, code, tool, input) {
  const { config, errors } = loadConfig(project.root);
  const mocks = ['readFileSync', 'readdirSync', 'statSync', 'appendFileSync', 'writeFileSync', 'mkdirSync'].map((name) => {
    const real = fs[name];
    return t.mock.method(fs, name, (file, ...others) => {
      if (String(file).startsWith(localOf(project))) throw Object.assign(new Error(`${code}: made up`), { code });
      return real(file, ...others);
    });
  });
  try {
    return preToolUse.handle({ session_id: 's', tool_name: tool, tool_input: input }, {
      root: project.root, config, configErrors: errors, places: [{ root: project.root, config, configErrors: errors, files: [at(project, FORM)] }],
    });
  } finally {
    for (const { mock } of mocks) mock.restore();
  }
}

test('an edit is refused whatever is wrong with the open requests', async (t) => {
  const project = setup(t, BLOCK);
  createRequest(project.root, { feature: 'checkout', checkpoint: 'structure', kind: 'approve' });
  const refusal = /the feature checkout is not ready for code/i;
  assert.match(denialOf(await beforeEdit(project, FORM)), refusal);
  for (const code of ['EACCES', 'EIO', 'ENOTDIR']) {
    assert.match(denialOf(answerWithout(t, project, code, 'Edit', { file_path: at(project, FORM) })), refusal);
  }
  replaceByFile(project, '.ux-superpowers/requests');
  assert.match(denialOf(await beforeEdit(project, FORM)), refusal);
});

test('a release is refused when the event log cannot be read, and the reason is named', async (t) => {
  const project = await setupEdited(t, BLOCK);
  assert.match(denialOf(await beforeShell(project, 'gh pr create')), /checkout/);
  for (const code of ['EACCES', 'EIO']) {
    const text = denialOf(answerWithout(t, project, code, 'Bash', { command: 'gh pr create' }));
    assert.match(text, new RegExp(`^gh pr create: The event log cannot be read \\(${code}\\).* these features .*: checkout\\.\n`));
    assert.match(text, /Tell the user/);
  }
  // A folder in the place of one log fails on every system.
  fs.rmSync(at(project, '.ux-superpowers/events/other.jsonl'), { force: true });
  fs.mkdirSync(at(project, '.ux-superpowers/events/other.jsonl'));
  assert.match(denialOf(await beforeShell(project, 'gh pr create')), /The event log cannot be read \(EISDIR\)/);
});

test('a log that cannot be read refuses no release when everything is verified, and in "warn" it is a note', async (t) => {
  const project = await setupEdited(t);
  const release = () => answerWithout(t, project, 'EACCES', 'Bash', { command: 'gh pr create' });
  assert.match(contextOf(release()), /The event log cannot be read/);
  project.passUpTo('verified');
  assert.equal(release(), null);
});

test('a file in the place of a local folder is the same as no folder, on every system', async (t) => {
  for (const rel of ['.ux-superpowers', '.ux-superpowers/requests', '.ux-superpowers/events']) {
    const project = setup(t);
    replaceByFile(project, rel);
    assert.deepEqual(pendingRequests(project.root), []);
    assert.deepEqual(readEvents(project.root), []);
    assert.match(contextOf(await hook(project, 'session-start')), /checkout/);
    const answer = contextOf(await type(project, 'ux-superpowers:approve', 'abcdef'));
    assert.match(answer, /abcdef/);
    assert.doesNotMatch(answer, /ENOTDIR/);
  }
});
