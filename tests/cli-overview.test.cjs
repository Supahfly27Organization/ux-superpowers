'use strict';

// What `ux status` says first when files are broken, and what the person who signs sees of reviews and findings.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { decideByHuman } = require('../scripts/lib/requests.cjs');
const { uxCommand } = require('../scripts/lib/paths.cjs');
const { makeFeature, makeApprovedFeature, makeNode } = require('./helpers.cjs');
const { UX, contextOf, hook, start } = require('./hooks-helpers.cjs');

const CONFIG = 'docs/ux-superpowers/config.json';

function setup(t, { make = makeFeature, ...options } = {}) {
  const feature = make(options);
  t.after(feature.cleanup);
  feature.write(CONFIG, { schema: 'ux/config@1', ui: { include: ['src/**'] } });
  return feature;
}

async function ux({ root }, ...args) {
  const { exit, stdout, stderr } = await start([UX, ...args], root, '');
  assert.equal(exit, 0, stderr);
  return stdout;
}

const codeIn = (text) => /^ {2}\/ux-superpowers:approve ([a-z2-7]{6})$/m.exec(text)[1];
/** The lines of a section, without the bullets. */
const sectionOf = (text, title) => {
  const lines = text.split('\n');
  const from = lines.findIndex((line) => line.startsWith(title));
  assert.ok(from >= 0, `no "${title}" in:\n${text}`);
  const rest = lines.slice(from + 1);
  return rest.slice(0, rest.findIndex((line) => !line.startsWith('  - '))).map((line) => line.slice(4));
};

const major = (feature, extra) => feature.find({
  id: 'FND-label-bbbb', severity: 'major', evidence: 'The amount has no label', recommendation: 'Add one', ...extra,
});

describe('overview', { concurrency: 8 }, () => {
  it('shows many nodes of one kind with the same state in one line, and --json keeps all of them', async (t) => {
    const feature = setup(t);
    const tokens = Array.from({ length: 12 }, (_, i) => makeNode(`TOK-c${i}-aaaa`));
    feature.addNodes('tokens.json', tokens.slice(0, 2), 'project');
    const open = async (...args) => (await ux(feature, 'status', 'project', ...args));
    const lines = async () => (await open()).split('\n').filter((line) => line.startsWith('    - '));
    // The first token of the example and two more: few enough to name each.
    assert.equal((await lines()).filter((line) => /^ {4}- TOK-/.test(line)).length, 3);

    feature.addNodes('tokens.json', tokens.slice(2), 'project');
    const found = await lines();
    assert.equal(found.length, 3, found.join('\n'));
    assert.match(found[0], /^ {4}- TOK-color-aaaa in .*tokens\.json has no approval yet: request approval for foundation\. The same goes for 12 more TOK, such as TOK-c0-aaaa, TOK-c1-aaaa$/);
    assert.match(found[1], /^ {4}- CMP-button-aaaa in .*components\.json has no approval yet/);

    // Another state of the same kind keeps a line of its own.
    feature.decide('project', 'foundation');
    feature.editNode('tokens.json', 'TOK-c3-aaaa', { title: 'Changed' }, 'project');
    feature.addNodes('tokens.json', ['x', 'y', 'z', 'w'].map((name) => makeNode(`TOK-${name}-aaaa`)), 'project');
    const mixed = await lines();
    assert.equal(mixed.filter((line) => /changed since/.test(line)).length, 1);
    assert.match(mixed.find((line) => /no approval yet/.test(line)), /TOK-x-aaaa .* 3 more TOK/);
    const { needs } = JSON.parse(await open('--json')).checkpoints.foundation;
    assert.deepEqual(needs.map(({ id }) => id).filter((id) => id !== 'CMP-button-aaaa'),
      ['TOK-c3-aaaa', 'TOK-x-aaaa', 'TOK-y-aaaa', 'TOK-z-aaaa', 'TOK-w-aaaa']);
  });

  // ---- Broken files

  it('a config that cannot be read comes first, and nobody is sent for a signature', async (t) => {
    const feature = setup(t);
    feature.passUpTo('design');
    assert.match(await ux(feature, 'status'), /approve checkout handoff/);
    feature.write(CONFIG, '<<<<<<< HEAD\n{}\n=======\n');
    const [all, one, started] = await Promise.all([
      ux(feature, 'status'), ux(feature, 'status', 'checkout'), hook(feature, 'session-start'),
    ]);
    for (const text of [all, one]) {
      assert.match(text, /^The config is invalid[^]*\n {2}- config\.json: .*JSON/);
      assert.equal(text.match(/config\.json: /g).length, 1);
      assert.match(text, /Next: repair docs\/ux-superpowers\/config\.json, then /);
    }
    for (const text of [all, one, contextOf(started)]) assert.doesNotMatch(text, /ux\.cjs" (request|approve)/);
  });

  it('the overview lists broken files first, and names the command that shows what is open', async (t) => {
    const feature = setup(t);
    feature.passUpTo('structure');
    feature.write(`${feature.dir}/screens.json`, '{');
    feature.write('docs/ux-superpowers/project/tokens.json', '{');
    const text = await ux(feature, 'status');
    const files = sectionOf(text, 'Files to repair:');
    assert.ok(text.startsWith('Files to repair:'));
    assert.equal(files.length, 2);
    assert.ok(files.some((line) => line.startsWith(`${feature.dir}/screens.json: `)));
    assert.doesNotMatch(text, /points above/);
    assert.ok(text.includes(`Next: see what is open: ${uxCommand('status checkout')}`), text);

    const passed = setup(t, { make: makeApprovedFeature, changeType: 'bugfix' });
    passed.write(`${passed.dir}/screens.json`, '{');
    assert.doesNotMatch(await ux(passed, 'status', 'checkout'), /nothing is open/);
  });

  // ---- Entries of ui.include

  const include = (feature, globs, more) =>
    feature.write(CONFIG, { schema: 'ux/config@1', ui: { include: globs }, ...more });
  const entries = (text) => [...text.matchAll(/ui\.include "([^"]*)" matches no file/g)].map((found) => found[1]);

  it('the status names every entry of ui.include that matches no file', async (t) => {
    const feature = setup(t);
    feature.write('Makefile', 'all:\n');
    feature.write('node_modules/kit/Button.vue', 'x\n');
    feature.write('.ux-superpowers/Draft.vue', 'x\n');
    include(feature, ['src/**', './src/', 'src/PayForm.tsx', 'Makefile', 'node_modules/kit/**', 'src', '/src/**', '.', '**/*.vue']);
    const [all, one] = await Promise.all([ux(feature, 'status'), ux(feature, 'status', 'checkout')]);
    for (const text of [all, one]) {
      assert.deepEqual(entries(text), ['src', '/src/**', '.', '**/*.vue']);
      assert.match(text, /"src" matches no file: .*"src\/\*\*"/);
      assert.match(text, /"\*\*\/\*\.vue" matches no file yet/);
      assert.doesNotMatch(text, /config is invalid|is empty/);
    }
  });

  /** Two links that lead to each other, which no walk can read. False where links cannot be created. */
  const addLoop = (t, { root }) => {
    const [one, other] = ['loop-a', 'loop-b'].map((name) => path.join(root, name));
    try {
      fs.symlinkSync(other, one, 'junction');
      fs.symlinkSync(one, other, 'junction');
      return true;
    } catch (error) {
      t.skip(`links cannot be created here: ${error.code}`);
      return false;
    }
  };

  it('the status says so when an entry of ui.include cannot be checked', async (t) => {
    const feature = setup(t);
    include(feature, ['loop-a/**', 'src/**', '**/*.vue']);
    if (!addLoop(t, feature)) return;
    const text = await ux(feature, 'status');
    assert.match(text, /ui\.include "loop-a\/\*\*" could not be checked: loop-a cannot be read \(ELOOP\)\. .*ux\.cjs" status/);
    // The loop is in the way of no other entry.
    assert.equal(text.match(/could not be checked/g).length, 1);
    assert.deepEqual(entries(text), ['**/*.vue']);
  });

  /**
   * `ux status` where reading the folder "locked" throws what `error` gives. Windows has no permission
   * that a test can take away, so the file system function is replaced in the process of the command.
   */
  const statusWithFailure = (t, error) => {
    const feature = setup(t);
    include(feature, ['**/*.vue']);
    feature.write('locked/a.txt', 'x\n');
    feature.write('preload.cjs', `const fs = require('node:fs');
const real = fs.readdirSync;
fs.readdirSync = (folder, ...rest) => {
  if (String(folder).endsWith('locked')) throw ${error};
  return real(folder, ...rest);
};
`);
    return start(['--require', path.join(feature.root, 'preload.cjs'), UX, 'status'], feature.root, '');
  };

  it('the status names a folder that it may not read, and still succeeds', async (t) => {
    const denied = "Object.assign(new Error('denied'), { code: 'EACCES', syscall: 'scandir', path: String(folder) })";
    const { exit, stdout, stderr } = await statusWithFailure(t, denied);
    assert.equal(exit, 0, stderr);
    assert.match(stdout, /ui\.include "\*\*\/\*\.vue" could not be checked: locked cannot be read \(EACCES\)/);
    assert.match(stdout, /Details: /);
  });

  it('the status does not hide an error that is not about a file', async (t) => {
    const { exit, stderr } = await statusWithFailure(t, "new TypeError('a mistake in the code')");
    assert.notEqual(exit, 0);
    assert.match(stderr, /a mistake in the code/);
  });

  it('the status says nothing about an empty ui.include while the config is invalid', async (t) => {
    const feature = setup(t);
    include(feature, ['app/**'], { unknownKey: true });
    const text = await ux(feature, 'status');
    assert.match(text, /config is invalid/);
    assert.doesNotMatch(text, /is empty|matches no file/);
  });

  // ---- Reviews and findings

  it('a request shows the reviews and every open finding', async (t) => {
    const feature = setup(t);
    feature.passUpTo('structure');
    const details = { independence: 'unverified', reason: '--by has no agent ID' };
    const producer = { type: 'agent', id: '', role: 'author' };
    feature.prove('ux-critique', { verdict: 'fail', producer, details });
    feature.prove('ux-critique', { producer, details });
    feature.prove('accessibility-design', { producer: { ...producer, role: 'ux-qa' }, details: { independence: 'verified' } });
    major(feature, { id: 'FND-small-cccc', severity: 'minor' });
    major(feature);
    major(feature, { id: 'FND-old-dddd' });
    major(feature, { id: 'FND-old-dddd', status: 'fixed' });
    major(feature, { id: 'FND-aside-eeee' });
    major(feature, { id: 'FND-aside-eeee', status: 'wont-fix' });
    feature.find();
    const text = await ux(feature, 'request', 'checkout', 'design');
    assert.deepEqual(sectionOf(text, 'Reviews, as of now:'), [
      'ux-critique by author: pass. Independence: unverified, because --by has no agent ID',
      'accessibility-design by ux-qa: pass. Independence: verified',
    ]);
    assert.match(sectionOf(text, 'Open critical findings:').join(), /^FND-focus-aaaa/);
    assert.deepEqual(sectionOf(text, 'Other open findings, as of now:'), [
      'FND-label-bbbb, major (SCR-pay-aaaa): The amount has no label. Recommended: Add one',
      'FND-small-cccc, minor (SCR-pay-aaaa): The amount has no label. Recommended: Add one',
    ]);
    // A checkpoint without reviews has no such section.
    assert.doesNotMatch(await ux(feature, 'request', 'checkout', 'structure'), /Reviews, as of now/);
  });

  it('a major finding recorded after the request leaves the code valid, a critical one does not', async (t) => {
    const feature = setup(t);
    feature.passUpTo('structure');
    feature.prove('ux-critique');
    feature.prove('accessibility-design');
    const text = await ux(feature, 'request', 'checkout', 'design');
    assert.match(text, /while the content it covers, the missing points and the critical findings stay the same/);
    assert.match(text, /Reviews and other findings.*do not end it/);
    assert.doesNotMatch(text, /everything above/);
    const code = codeIn(text);
    const now = () => ({ now: new Date().toISOString() });
    major(feature, { at: now().now });
    feature.prove('ux-critique', { at: now().now });
    assert.match(sectionOf(await ux(feature, 'show', code), 'Other open findings').join(), /FND-label-bbbb/);
    feature.find();
    const refused = decideByHuman(feature.root, { code, action: 'approve' });
    assert.equal(refused.ok, false);
    assert.match(refused.message, /critical finding FND-focus-aaaa/);

    const other = setup(t);
    other.passUpTo('structure');
    const second = codeIn(await ux(other, 'request', 'checkout', 'design'));
    major(other);
    assert.equal(decideByHuman(other.root, { code: second, action: 'approve' }).ok, true);
  });

  it('the status lists open findings, and an audit with one is not finished', async (t) => {
    const audit = setup(t, { changeType: 'audit' });
    assert.match(await ux(audit, 'status', 'checkout'), /Next: nothing is open/);
    major(audit);
    const [one, all] = await Promise.all([ux(audit, 'status', 'checkout'), ux(audit, 'status')]);
    assert.match(sectionOf(one, 'Open findings:').join(), /^FND-label-bbbb, major .*no label/);
    assert.ok(one.includes(uxCommand('finding checkout --id <finding-id> --status fixed')), one);
    assert.ok(all.includes(`Next: see the open findings: ${uxCommand('status checkout')}`), all);
    for (const text of [one, all]) assert.doesNotMatch(text.split('checkout (audit)')[1], /nothing is open/);
    major(audit, { status: 'fixed' });
    const done = await ux(audit, 'status', 'checkout');
    assert.match(done, /Next: nothing is open/);
    assert.doesNotMatch(done, /Open findings/);

    const verified = setup(t, { make: makeApprovedFeature });
    major(verified);
    verified.find();
    const lines = sectionOf(await ux(verified, 'status', 'checkout'), 'Open findings:');
    assert.deepEqual(lines.map((line) => line.split(' (')[0]), ['FND-focus-aaaa, critical', 'FND-label-bbbb, major']);
  });

  it('critical and major findings that are left as they are stay in sight', async (t) => {
    const feature = setup(t, { make: makeApprovedFeature });
    const HEADING = 'Critical and major findings left as they are (wont-fix):';
    const leave = (more) => {
      major(feature, { ...more, at: '2026-12-01T00:00:00Z' });
      major(feature, { ...more, at: '2026-12-02T00:00:00Z', status: 'wont-fix' });
    };
    leave({ id: 'FND-minor-cccc', severity: 'minor' });
    assert.doesNotMatch(await ux(feature, 'status', 'checkout'), /left as/);
    leave({ id: 'FND-decided-dddd', reason: 'The owner: only two people use it' });
    leave({ id: 'FND-silent-eeee' });
    const [text, all, one, every] = await Promise.all([
      ux(feature, 'status', 'checkout'), ux(feature, 'status'), ux(feature, 'status', 'checkout', '--json'), ux(feature, 'status', '--json'),
    ]);
    const [decided, silent, ...more] = sectionOf(text, HEADING);
    assert.match(decided, /^FND-decided-dddd, major .*Decided: The owner: only two people use it$/);
    assert.match(silent, /^FND-silent-eeee, major .*does not say which person decided it, so it counts as open$/);
    assert.deepEqual(more, []);
    assert.doesNotMatch(text, /Open findings:/);
    assert.match(text, /Next: nothing is open, apart from the findings that were left as they are$/m);
    assert.ok(all.includes(`Next: nothing is open, but findings were left as they are: ${uxCommand('status checkout')}`), all);
    for (const { findings } of [JSON.parse(one), JSON.parse(every).features[0]]) {
      assert.deepEqual(findings.open, []);
      assert.deepEqual(findings.left.map(({ id, reason }) => [id, reason]),
        [['FND-decided-dddd', 'The owner: only two people use it'], ['FND-silent-eeee', undefined]]);
    }
    assert.equal(sectionOf(await ux(feature, 'request', 'checkout', 'design'), HEADING).length, 2);

    // A critical one still holds up its checkpoint, so it is open too.
    feature.find({ status: 'wont-fix' });
    const critical = await ux(feature, 'status', 'checkout');
    for (const heading of ['Open findings:', HEADING]) assert.match(sectionOf(critical, heading)[0], /^FND-focus-aaaa, critical/);
    major(feature, { id: 'FND-silent-eeee', at: '2026-12-03T00:00:00Z', status: 'fixed' });
    assert.doesNotMatch(await ux(feature, 'status', 'checkout'), /FND-silent/);
  });

  it('a finished fix that is out of date may be retired', async (t) => {
    const fix = setup(t, { make: makeApprovedFeature, changeType: 'bugfix' });
    assert.doesNotMatch(await ux(fix, 'status', 'checkout'), /finished/);
    fix.write('src/PayForm.tsx', 'export const PayForm = () => 1;\n');
    const text = await ux(fix, 'status', 'checkout');
    assert.match(text, /Next: run engineering-tests, then .*If this fix is finished and other work claims its files/);
    assert.match(text, /features\/checkout\/.*docs\/ci\.md/);
  });
});
