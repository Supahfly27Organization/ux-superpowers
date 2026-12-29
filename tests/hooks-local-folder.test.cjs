'use strict';

// A refusal does not depend on `.ux-superpowers/`: what is there may add to an answer, never prevent a refusal.
// And what cannot be read, there or in the folder of the features, is not taken for "there is none".
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { loadFeature } = require('../scripts/lib/artifacts.cjs');
const { loadConfig } = require('../scripts/lib/config.cjs');
const { readEvents } = require('../scripts/lib/events.cjs');
const { createRequest, pendingRequests } = require('../scripts/lib/requests.cjs');
const { readFeature } = require('../scripts/lib/support.cjs');
const preToolUse = require('../scripts/hooks/pre-tool-use.cjs');
const {
  UX, at, beforeEdit, beforeShell, contextOf, denialOf, edit, eventsOf, hook, review, setup, setupEdited, start, stop, type,
} = require('./hooks-helpers.cjs');
const { authorsOf } = require('./helpers.cjs');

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
    assert.match(text, new RegExp(`^gh pr create: The event log in \\.ux-superpowers/events .* cannot be read \\(${code}\\).* these features .*: checkout\\.\n`));
    assert.match(text, /Tell the user/);
  }
  // A folder in the place of one log fails on every system.
  const log = logOf(project);
  fs.rmSync(at(project, log));
  fs.mkdirSync(at(project, log));
  const text = denialOf(await beforeShell(project, 'gh pr create'));
  assert.ok(text.includes(`${log} cannot be read (EISDIR)`), text);
});

test('a log that cannot be read refuses no release when everything is verified, and in "warn" it is a note', async (t) => {
  const project = await setupEdited(t);
  const release = () => answerWithout(t, project, 'EACCES', 'Bash', { command: 'gh pr create' });
  assert.match(contextOf(release()), /The event log in \.ux-superpowers\/events cannot be used/);
  project.passUpTo('verified');
  assert.equal(release(), null);
});

test('a file in the place of a local folder keeps no hook from its answer, on every system', async (t) => {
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

const EVENTS = '.ux-superpowers/events';
const FEATURES = 'docs/ux-superpowers/features';
const release = (project) => beforeShell(project, 'gh pr create');
const remove = (project, rel) => fs.rmSync(at(project, rel), { recursive: true, force: true });
const logOf = (project) => {
  const [name] = fs.readdirSync(at(project, `${EVENTS}/files`));
  return `${EVENTS}/files/${name}`;
};

/** Checks that need a folder without permission mean nothing for root, and Windows has no such modes. */
const NEEDS_MODES = { skip: (process.platform === 'win32' || process.getuid() === 0) && 'permissions do not hold here' };

/** Makes a project, takes all permissions of a file or folder in it away for the check, and gives them back. */
async function withLocked(make, relOf, check) {
  const cleanups = [];
  const project = await make({ after: (fn) => cleanups.push(fn) });
  const rel = relOf(project);
  const absPath = at(project, rel);
  const { mode } = fs.statSync(absPath);
  fs.chmodSync(absPath, 0o000);
  try {
    await check(project, rel);
  } finally {
    fs.chmodSync(absPath, mode);
    for (const cleanup of cleanups) cleanup();
  }
}

/** Puts a link that leads nowhere in the place of a folder. */
function linkNowhere(project, rel) {
  remove(project, rel);
  fs.symlinkSync(at(project, 'gone'), at(project, rel), 'junction');
}

for (const rel of ['.ux-superpowers', EVENTS, `${EVENTS}/files`]) {
  test(`only a missing ${rel} means that nothing was edited`, async (t) => {
    const project = await setupEdited(t, BLOCK);
    for (const [replace, why] of [[replaceByFile, 'is not a folder'], [linkNowhere, 'is a link that leads nowhere']]) {
      replace(project, rel);
      const text = denialOf(await release(project));
      assert.ok(text?.includes(`${rel} ${why}`), `${why}: ${text}`);
      assert.match(text, /these features have code that is not verified: checkout/);
      assert.match(text, /\.ux-superpowers\/events.*repair .* its permissions, or move it away.*unverified/);
    }
    remove(project, rel);
    assert.equal(await release(project), null);
  });
}

test('a log without one readable line refuses a release, and a torn edit among others counts as an edit', async (t) => {
  const project = await setupEdited(t, BLOCK);
  const log = logOf(project);
  const lines = project.read(log).trim();
  for (const text of [`\n${lines.slice(0, -20)}\n`, '\0'.repeat(200), '']) {
    project.write(log, text);
    assert.match(denialOf(await release(project)), /has no line that can be read/);
  }
  // The lost line is about the file that the other line names, whatever that line is.
  const other = JSON.stringify({ ...JSON.parse(lines), type: 'other' });
  project.write(log, `\n${other}\n\n${lines.slice(0, -20)}\n`);
  assert.match(denialOf(await release(project)), /checkout has not passed/);
  // A line that is lost says nothing about a feature that nobody touched.
  project.write(log, `\n${JSON.stringify({ ...JSON.parse(lines), subject: 'README.md', data: {} })}\n\n{"torn\n`);
  assert.equal(await release(project), null);
});

test('the status names a log without one readable line, as a release does', async (t) => {
  const project = await setupEdited(t, BLOCK);
  const log = logOf(project);
  const status = async () => (await start([UX, 'status'], project.root, '')).stdout;
  const lines = project.read(log);
  project.write(log, `${lines}\n{"torn\n`);
  assert.doesNotMatch(await status(), /event log/);
  project.write(log, `\n${lines.trim().slice(0, -20)}\n`);
  assert.ok((await status()).includes(`The event log in ${EVENTS} cannot be used: ${log} has no line that can be read. A person can repair`));
});

test('evidence and status name the folder of a log that cannot be used, and the way out', async (t) => {
  const project = await setupEdited(t, BLOCK);
  const status = () => start([UX, 'status'], project.root, '');
  assert.doesNotMatch((await status()).stdout, /event log/);
  fs.rmSync(at(project, `${EVENTS}/other.jsonl`), { force: true });
  fs.mkdirSync(at(project, `${EVENTS}/other.jsonl`));
  const WAY_OUT = /The event log in \.ux-superpowers\/events .*other\.jsonl.*person can repair.*permissions, or move it away.*unverified/;
  const refused = await review(project, 'r', 'frontend-review');
  assert.equal(refused.exit, 2);
  assert.match(refused.stderr, WAY_OUT);
  assert.match((await status()).stdout, WAY_OUT);
  const json = JSON.parse((await start([UX, 'status', '--json'], project.root, '')).stdout);
  assert.ok(json);
  // The way out works.
  remove(project, EVENTS);
  assert.match((await review(project, 'r', 'frontend-review')).stdout, /unverified/);
});

test('a note is given again when nobody can write down that it was given', async (t) => {
  const project = setup(t, { config: { enforcement: 'block', ui: { include: ['web/**'], unknown: 'warn' } } });
  replaceByFile(project, '.ux-superpowers/sessions');
  for (let time = 0; time < 2; time += 1) {
    assert.match(contextOf(await beforeEdit(project, 'web/Loose.tsx')), /no feature or component claims it/);
  }
});

test('a file in the place of the features folder is not "no features"', async (t) => {
  const project = await setupEdited(t, BLOCK);
  replaceByFile(project, FEATURES);
  execFileSync('git', ['init', '-q'], { cwd: project.root });
  execFileSync('git', ['add', '-A'], { cwd: project.root });
  execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.com', 'commit', '-qm', 'x'], { cwd: project.root });
  const why = /docs\/ux-superpowers\/features:? is not a folder/;
  assert.match(denialOf(await beforeEdit(project, FORM)), why);
  assert.match(denialOf(await release(project)), why);
  assert.match(contextOf(await hook(project, 'session-start')), why);
  for (const args of [['status'], ['check', '--base', 'HEAD'], ['lint', 'checkout'], ['status', 'checkout']]) {
    const { stdout, stderr } = await start([UX, ...args], project.root, '');
    assert.match(stdout + stderr, why, args.join(' '));
    assert.doesNotMatch(stdout + stderr, /\n\s+at /, args.join(' '));
  }
  // The edit is still written down.
  await edit(project, 'src/Later.tsx', 'x\n');
  assert.ok(eventsOf(project).some(({ subject }) => subject === 'src/Later.tsx'));
  // Without the folder there are no features.
  remove(project, FEATURES);
  assert.equal(await release(project), null);
});

test('a claim that the work is done gets a message, once, when nobody can read which features there are', async (t) => {
  for (const enforcement of ['warn', 'block']) {
    const project = await setupEdited(t, { config: { enforcement } });
    replaceByFile(project, FEATURES);
    assert.equal(await stop(project, 'The form is still open.'), null);
    const { systemMessage, ...others } = await stop(project);
    assert.match(systemMessage, /^UX Superpowers: docs\/ux-superpowers\/features is not a folder.*person has to repair it.*nobody knows whether .* verified\.\nNext: .*ux\.cjs" status$/);
    // Claude cannot repair it, so nothing makes it go on.
    assert.deepEqual(others, {});
    assert.equal(await stop(project), null);
  }
  const off = await setupEdited(t, { config: { enforcement: 'off' } });
  replaceByFile(off, FEATURES);
  assert.equal(await stop(off), null);
});

test('a release names a feature whose feature.json is damaged', async (t) => {
  const project = setup(t, BLOCK);
  assert.equal(await release(project), null);
  project.write(`${project.dir}/feature.json`, '{ "slug": ');
  assert.match(denialOf(await release(project)), /Nobody knows whether some features.*features\/checkout\/feature\.json/);
});

for (const [rel, named] of [
  [FEATURES, /docs\/ux-superpowers\/features cannot be read \(EACCES\)/],
  [`${FEATURES}/checkout`, /features\/checkout/],
  [`${FEATURES}/checkout/feature.json`, /features\/checkout\/feature\.json|checkout is not ready/],
]) {
  test(`without permission for ${rel}, nothing passes in silence`, NEEDS_MODES, async () => {
    for (const [enforcement, read] of [['block', denialOf], ['warn', contextOf]]) {
      await withLocked((t) => setup(t, { config: { enforcement } }), () => rel, async (project) => {
        const [edited, released] = [read(await beforeEdit(project, FORM)) ?? '', read(await release(project)) ?? ''];
        assert.match(edited, named);
        assert.match(released, /^gh pr create: .*docs\/ux-superpowers\/features/);
        // Nobody can repair a file in a locked folder.
        if (!rel.endsWith('.json')) assert.doesNotMatch(edited + released, /feature\.json/);
        const { stdout, stderr } = await start([UX, 'status'], project.root, '');
        assert.match(stdout + stderr, /cannot be read \(EACCES\)/);
        assert.doesNotMatch(stdout + stderr, /\n\s+at /);
      });
    }
  });
}

test('a command names the locked folder of a feature, and not a file in it', (t) => {
  const project = setup(t);
  const folder = at(project, `${FEATURES}/checkout`);
  for (const name of ['readFileSync', 'readdirSync', 'accessSync']) {
    const real = fs[name];
    t.mock.method(fs, name, (file, ...others) => {
      if (path.resolve(String(file)).startsWith(folder)) throw Object.assign(new Error('EACCES: made up'), { code: 'EACCES' });
      return real(file, ...others);
    });
  }
  assert.throws(() => readFeature(project.root, 'checkout'), (error) => {
    assert.match(error.message, /Repair docs\/ux-superpowers\/features\/checkout: cannot be read \(EACCES\)/);
    assert.doesNotMatch(error.message, /feature\.json/);
    return true;
  });
});

test('a release names a damaged file that can claim the edited code', async (t) => {
  const project = setup(t, BLOCK);
  project.edit('feature.json', (data) => { data.sources = []; });
  project.passUpTo('handoff');
  await edit(project, FORM, 'export const PayForm = () => 1;\n');
  assert.match(denialOf(await release(project)), /checkout has not passed/);
  project.write(`${project.dir}/handoff.json`, '{');
  assert.match(denialOf(await release(project)) ?? '', /Nobody knows whether some features.*features\/checkout\/handoff\.json/);
});

test('a release names a file once, however much is wrong in it', async (t) => {
  const project = setup(t, BLOCK);
  project.edit('screens.json', ({ nodes }) => nodes.push({ id: 'one' }, { id: 'two' }, { id: 'three' }));
  const text = denialOf(await release(project));
  assert.match(text, /these cannot be read: .*screens\.json/);
  assert.equal(text.split('screens.json').length, 2, text);
});

for (const rel of [FEATURES, `${FEATURES}/checkout`]) {
  test(`the author of an edit is kept when ${rel} can be entered but not listed`, NEEDS_MODES, async () => {
    const [screens, id] = [`${FEATURES}/checkout/screens.json`, 'SCR-pay-aaaa'];
    const save = async (project, agent, title) => {
      const originalFile = project.read(screens);
      project.editNode('screens.json', id, { title });
      await edit(project, screens, undefined, { agent_id: agent, tool_response: { originalFile } });
    };
    const cleanups = [];
    const project = setup({ after: (fn) => cleanups.push(fn) });
    try {
      await save(project, 'first', 'One');
      fs.chmodSync(at(project, rel), 0o311);
      await save(project, 'hidden', 'Two');
      fs.chmodSync(at(project, rel), 0o755);
      await save(project, 'last', 'Three');
      const { own } = loadFeature(project.root, 'checkout').nodes.get(id);
      assert.deepEqual(authorsOf(project.root, { [id]: own }), ['first', 'hidden', 'last']);
    } finally {
      fs.chmodSync(at(project, rel), 0o755);
      for (const cleanup of cleanups) cleanup();
    }
  });
}

test('without permission for the log, a release is refused and the way out is named', NEEDS_MODES, async () => {
  for (const relOf of [() => '.ux-superpowers', () => EVENTS, () => `${EVENTS}/files`, logOf]) {
    await withLocked((t) => setupEdited(t, BLOCK), relOf, async (project, rel) => {
      // Any other place leads to a repair that fails with "Permission denied".
      const sentence = `The event log in .ux-superpowers/events cannot be used: ${rel} cannot be read (EACCES). `
        + `A person can repair ${rel} and its permissions, or move it away`;
      const status = await start([UX, 'status'], project.root, '');
      const evidence = await review(project, 'r', 'frontend-review');
      for (const text of [denialOf(await release(project)), status.stdout, evidence.stderr]) {
        assert.ok(text?.includes(sentence), `${rel}: ${text}`);
      }
    });
  }
});
