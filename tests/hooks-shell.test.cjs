'use strict';

const { describe, it, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadConfig } = require('../scripts/lib/config.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { appendEvent } = require('../scripts/lib/events.cjs');
const { quickest, assertGrowsInProportion } = require('./helpers.cjs');
const preToolUse = require('../scripts/hooks/pre-tool-use.cjs');
const { findRelease, runsApprovalHook, startsApproval } = require('../scripts/hooks/shell.cjs');
const {
  DOCS, at, contextOf, denialOf, beforeShell, edit, setup, setupEdited, eventsOf, assertNothingAllowed,
} = require('./hooks-helpers.cjs');

describe('hooks', { concurrency: 8 }, () => {
  // ---- PreToolUse: shell

  it('a release command is denied in block and noted in warn while verified is open', async (t) => {
    const blocking = await setupEdited(t, { config: { enforcement: 'block' } });
    const [denied, noted, powershell, harmless] = await Promise.all([
      beforeShell(blocking, 'git push && gh pr create --fill'),
      beforeShell(await setupEdited(t), 'npm publish'),
      beforeShell(blocking, 'gh pr merge 12', { tool_name: 'PowerShell' }),
      beforeShell(blocking, 'gh pr view 12'),
    ]);
    assert.match(denialOf(denied), /checkout.*verified.*ux\.cjs" status checkout/s);
    assert.match(contextOf(noted), /checkout.*verified/s);
    assert.ok(denialOf(powershell));
    assert.equal(harmless, null);
  });

  it('a release command is not held up by features without a logged edit of a UI file', async (t) => {
    const project = setup(t, { config: { enforcement: 'block' } });
    project.passUpTo('handoff');
    await Promise.all([
      edit(project, 'server/api.ts', 'x\n'), edit(project, `${project.dir}/screens.json`), edit(project, 'src/Gone.tsx'),
    ]);
    assert.equal(await beforeShell(project, 'gh pr create'), null);

    // The log names the first of several features, but the file belongs to both. The first one is a finished repair.
    project.write(`${DOCS}/features/a-fix/feature.json`, {
      schema: 'ux/feature@1', slug: 'a-fix', title: 'F', changeType: 'bugfix', sources: ['src/New.tsx'], documents: [],
    });
    await edit(project, 'src/New.tsx', 'export const n = 1;\n');
    assert.equal(eventsOf(project).at(-1).feature, 'a-fix');
    project.prove('engineering-tests', { covers: {}, sources: { 'src/New.tsx': hashFile(at(project, 'src/New.tsx')) } }, 'a-fix');
    const text = denialOf(await beforeShell(project, 'gh pr create'));
    assert.match(text, /checkout has not passed/);
    assert.doesNotMatch(text, /a-fix/);
  });

  it('starting claude with a typed approval is denied in every mode', async (t) => {
    const command = 'claude -p "/ux-superpowers:approve abc234"';
    const outputs = await Promise.all(['off', 'warn'].map((enforcement) =>
      beforeShell(setup(t, { config: { enforcement } }), command)));
    for (const output of outputs) assert.match(denialOf(output), /person/);
  });

  it('calling the hook for typed approvals is denied in every mode', async (t) => {
    const command = 'echo "{}" | node "/p/scripts/hook.cjs" user-prompt-expansion';
    const outputs = await Promise.all(['off', 'warn'].map((enforcement) =>
      beforeShell(setup(t, { config: { enforcement } }), command)));
    for (const output of outputs) assert.match(denialOf(output), /typed approval.*person.*terminal/s);
  });

  it('a release command prints nothing when every feature is verified', async (t) => {
    const project = await setupEdited(t, { config: { enforcement: 'block' } });
    for (const check of ['engineering-tests', 'frontend-review', 'ux-verification']) project.prove(check);
    assert.equal(await beforeShell(project, 'gh pr create'), null);
  });
});

/** Ten features that are ready for code, and a log with an edit of `files` UI files of the first one. */
function makeBusyProject(t, enforcement, files) {
  const project = setup(t, { config: { enforcement } });
  for (let i = 1; i < 10; i += 1) {
    project.addFeature(`f${i}`);
    project.edit('feature.json', (data) => { data.sources = [`other${i}/**`]; }, `f${i}`);
    project.edit('handoff.json', (data) => { data.nodes.at(-1).files = [`other${i}/A.tsx`]; }, `f${i}`);
  }
  for (let i = 0; i < files; i += 1) {
    appendEvent(project.root, {
      type: 'artifact.revised', subject: `src/x${i}.tsx`, actor: { type: 'agent', id: 'a' }, data: { sha256: 'x' },
    });
  }
  return project;
}

/** The release check itself, without its time limits and without a process around it. */
function releaseCheck(project) {
  const context = { root: project.root, config: loadConfig(project.root).config, limits: { log: Infinity, all: Infinity } };
  return () => preToolUse.handle({ tool_name: 'Bash', tool_input: { command: 'gh pr create' } }, context);
}

test('a release check looks through a long log quickly', async (t) => {
  const project = makeBusyProject(t, 'warn', 600);
  const texts = [];
  const ms = await quickest(async () => texts.push(contextOf(await beforeShell(project, 'gh pr create'))));
  for (const text of texts) assert.match(text, /checkout has not passed/);
  assert.ok(texts.some((text) => !/ran out of time/.test(text)), texts[0]);
  // About 0.4 s on an idle computer. The time limit would end it after 4 s.
  assert.ok(ms < 3000, `${ms} ms`);
  const long = (files) => releaseCheck(makeBusyProject(t, 'warn', files));
  await assertGrowsInProportion(t, 'a log of 300 edits', long(300), long(600), 400);
});

test('a release check that runs out of time names what it did not check', (t) => {
  const input = { session_id: 's-1', tool_name: 'Bash', tool_input: { command: 'gh pr create' } };
  const check = (enforcement, limits, change = () => {}) => {
    const project = makeBusyProject(t, enforcement, 1);
    change(project);
    const { config } = loadConfig(project.root);
    return preToolUse.handle(input, { root: project.root, config, configErrors: [], places: [], limits });
  };
  const noted = check('warn', { log: 0, all: 0 });
  assert.equal(denialOf(noted), undefined);
  const outOfTime = /^gh pr create: The check ran out of time.* these features .*: checkout, f1, .*\.\n/;
  assert.match(contextOf(noted), outOfTime);
  assert.match(contextOf(noted), /\nNext: node .* status$/);
  assert.doesNotMatch(contextOf(noted), /themselves|omplete verified/);
  const denied = denialOf(check('block', { log: 0, all: 0 }));
  assert.match(denied, outOfTime);
  assert.match(denied, /the user.*themselves/s);
  // With time left for the status, what is verified needs no further check.
  const verified = (project) => {
    project.passUpTo('verified');
    for (let i = 1; i < 10; i += 1) fs.rmSync(at(project, `${DOCS}/features/f${i}`), { recursive: true });
  };
  assert.equal(check('block', { log: 0, all: 60_000 }, verified), null);
  assert.match(denialOf(check('block', { log: 0, all: 60_000 })), /not verified: checkout, f1/);
  assert.match(denialOf(check('block', { log: 0, all: 0 }, verified)), /not verified: checkout\./);
  // A complete search says nothing about time.
  const whole = denialOf(check('block', { log: 60_000, all: 60_000 }));
  assert.match(whole, /checkout has not passed/);
  assert.doesNotMatch(whole, /ran out of time|f1/);
});

test('release commands are found where a command starts, and nowhere else', () => {
  const found = {
    'gh pr create': 'gh pr create',
    'cd app && gh  pr   merge 3 --squash': 'gh pr merge',
    'npm test; npm publish --access public': 'npm publish',
    'GH_TOKEN=x gh release create v1': 'gh release create',
    'gh -R me/app pr create --title "x"': 'gh pr create',
    'gh pr create --body "$(cat <<\'EOF\'\nIt\'s ready\nEOF\n)"': 'gh pr create',
    'if true; then gh pr create; fi': 'gh pr create',
    '& gh.exe pr create': 'gh pr create',
    'npm --registry http://localhost publish': 'npm publish',
    'echo hi\ngh pr \\\n  create': 'gh pr create',
    'gh pr new --fill': 'gh pr new',
    'cat <<< x\ngh pr create': 'gh pr create',
    'bash -eo pipefail -c "gh pr create"': 'gh pr create',
    'pwsh -NoProfile -Command "gh pr create"': 'gh pr create',
    'cmd /c "gh pr create"': 'gh pr create',
    '"C:\\Program Files\\Git\\bin\\bash.exe" -lc \'echo "a b" && gh pr create\'': 'gh pr create',
    'echo "an open quote; gh pr merge 1': 'gh pr merge',
    'URL=$(gh pr create --fill)': 'gh pr create',
    'echo "made $(gh pr create --title "x y")"': 'gh pr create',
    'timeout 60 gh pr create': 'gh pr create',
    'timeout -k 5 60s gh pr create': 'gh pr create',
    'bash -c "gh pr create --fill"': 'gh pr create',
    '& "C:\\Program Files\\GitHub CLI\\gh.exe" pr create': 'gh pr create',
    'npm publish --dry-run && npm publish': 'npm publish',
  };
  for (const [command, name] of Object.entries(found)) assert.equal(findRelease(command), name, command);
  for (const command of [
    'gh pr view 1', 'npm run publish', 'echo gh pr create', 'git commit -m "docs; gh pr create"', 'grep -rn "npm publish" .',
    "git commit -F - <<'EOF'\ngh pr create is blocked now\nEOF", "git commit -m @'\ngh pr create\n'@", 'my-npm publish',
    'grep -c "gh pr create" README.md', "bash -c \"git commit -m 'a; gh pr create'\"", "git -c 'x=\ngh pr create' status", 'python -c "\nnpm publish"',
    'bash -c "grep -c \\"gh pr create\\" README.md"', '# gh pr create', 'npm publish --dry-run', 'npm --dry-run publish', 'npm publish --help', 'gh pr create -h',
    'gh pr create --dry-run | cat', 'git commit -m "docs: \\$(gh pr create)"', 'gh pr list && echo create', '', undefined,
  ]) {
    assert.equal(findRelease(command), null, command);
  }
});

/** Judges a command that starts with `start` and repeats `part` up to the length. */
const judging = (judge, start, part, length) => {
  const command = `${start}${part.repeat(Math.floor(length / part.length))}`;
  return () => judge(command);
};

test('long commands take no noticeable time, and very long ones are not checked', async (t) => {
  for (const part of [';a=;(', '<<a\n', '"', "'", '@"\n', 'npm publish -h;', '-c "', 'timeout 1 ', '$(', '/', 'sudo ', '"\\', '\\"', '\'"', 'bash -c "',
    'bash -c \'"', 'bash -a ']) {
    const long = (length) => judging(findRelease, 'gh ', part, length);
    await assertGrowsInProportion(t, JSON.stringify(part), long(49_500), long(99_000), 120);
  }
  assert.equal(findRelease(`${' '.repeat(99_000)}gh pr create`), 'gh pr create');
  assert.equal(findRelease(`${' '.repeat(101_000)}gh pr create`), null);
});

test('a call of claude with a typed approval is told from text about it', () => {
  for (const command of [
    'claude -p "/ux-superpowers:approve abc234"', 'echo "/ux-superpowers:reject abc234 no" | claude -p',
    'cd x && CI=1 claude.cmd -p \'/ux-superpowers:approve abc234\'', 'npx -y @anthropic-ai/claude-code -p "/ux-superpowers:approve a"',
    'bash -c "claude -p \\"/ux-superpowers:approve abc234\\""', '& "C:\\bin\\claude.exe" -p "/ux-superpowers:approve a"',
  ]) {
    assert.equal(startsApproval(command), true, command);
  }
  for (const command of [
    'claude -p "fix the test"', 'grep -rn "/ux-superpowers:approve" ~/.claude', 'cat claude.md "/ux-superpowers:approve"',
    'git commit -m "claude cannot type /ux-superpowers:approve"', undefined,
  ]) {
    assert.equal(startsApproval(command), false, String(command));
  }
});

test('a call of the hook for typed approvals is told from text about it', () => {
  const HOOK = '/p/scripts/hook.cjs';
  for (const command of [
    `node ${HOOK} user-prompt-expansion`, `echo '{"command_args":"abc234"}' | node "${HOOK}" user-prompt-expansion`,
    'node "C:\\my plugins\\ux\\scripts\\hook.cjs" "user-prompt-expansion" < in.json', `cd x && CI=1 node.exe --no-warnings ${HOOK} 'user-prompt-expansion'`,
    '"C:\\Program Files\\nodejs\\node.exe" hook.cjs user-prompt-expansion', `${HOOK} user-prompt-expansion`,
    `bash -c "node ${HOOK} user-prompt-expansion < in.json"`, `node \\\n  ${HOOK} \\\n  user-prompt-expansion`,
    'node "$CLAUDE_PLUGIN_ROOT/scripts/hook.cjs" user-prompt-expansion',
  ]) {
    assert.equal(runsApprovalHook(command), true, command);
  }
  for (const command of [
    `node ${HOOK} session-start`, 'grep -rn "hook.cjs user-prompt-expansion" docs', 'grep -n hook.cjs user-prompt-expansion.cjs',
    'echo node hook.cjs user-prompt-expansion', 'git commit -m "node hook.cjs user-prompt-expansion"', 'cat scripts/hooks/user-prompt-expansion.cjs',
    'node --test tests/hooks.test.cjs && git log -S user-prompt-expansion', undefined,
  ]) {
    assert.equal(runsApprovalHook(command), false, String(command));
  }
});

test('a long command is searched for that hook quickly', async (t) => {
  for (const part of ['node ', 'hook.cjs user-prompt-expansion ', 'then node ', 'sudo ', '/', ';a=;(', '"', 'node hook.cjs user-prompt-expansio ']) {
    const long = (length) => judging(runsApprovalHook, 'hook.cjs user-prompt-expansion ', part, length);
    await assertGrowsInProportion(t, JSON.stringify(part), long(49_500), long(99_000), 120);
  }
});

// ---- What was printed

test('no event ever prints permissionDecision "allow" or updatedInput', () => {
  assertNothingAllowed(5);
});
