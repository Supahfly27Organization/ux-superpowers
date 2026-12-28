'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { deriveFeature, deriveProject } = require('../scripts/lib/derive.cjs');
const { describeProblem, isError, lint } = require('../scripts/lib/lint.cjs');

const EXAMPLE = path.join(__dirname, '..', 'examples', 'checkout');
const FEATURE = 'docs/ux-superpowers/features/checkout';
const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');

const filesBelow = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name));
const read = (file) => fs.readFileSync(file, 'utf8');
const states = ({ checkpoints }) => Object.fromEntries(Object.entries(checkpoints).map(([name, { status }]) => [name, status]));
const PASSED = { brief: 'not-applicable', structure: 'passed', design: 'passed', handoff: 'passed', verified: 'passed' };

/** A copy that a test may change. */
function copyExample(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ux example '));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(EXAMPLE, root, { recursive: true });
  const change = (rel, from, to) => {
    const file = path.join(root, rel);
    const text = read(file);
    assert.ok(text.includes(from), `${rel} does not hold "${from}"`);
    fs.writeFileSync(file, text.replace(from, to));
  };
  return { root, change };
}

const status = (root) => spawnSync(process.execPath, [UX, 'status', 'checkout'], { cwd: root, encoding: 'utf8' });

test('the example is what its README says: everything passed', () => {
  const result = deriveFeature(EXAMPLE, 'checkout');
  assert.deepEqual(states(result), PASSED);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.invalid, []);
  assert.equal(deriveProject(EXAMPLE).checkpoints.foundation.status, 'passed');
  const shown = status(EXAMPLE);
  assert.equal(shown.status, 0, shown.stderr);
  assert.match(shown.stdout, /Next: nothing is open/);
});

// Whoever adds a rule that the example breaks extends the example.
test('no rule of ux lint finds an error in the example', () => {
  for (const owner of ['checkout', 'project']) {
    assert.deepEqual(lint(EXAMPLE, owner).filter(isError).map(describeProblem), [], owner);
  }
});

test('the config and the README are what the tests and the reader rely on', () => {
  assert.deepEqual(JSON.parse(read(path.join(EXAMPLE, 'docs/ux-superpowers/config.json'))),
    { schema: 'ux/config@1', enforcement: 'warn', ui: { include: ['src/**/*.js'] } });
  const readme = read(path.join(EXAMPLE, 'README.md')).replace(/\s+/g, ' ');
  for (const sentence of [
    '**The approvals and check results here are samples.**',
    'No person approved anything, and no test or review was run.',
    '`structure` is now `stale`, and the checkpoints after it are `blocked`.',
    'Only `verified` changes, to `stale`',
  ]) assert.ok(readme.includes(sentence), `README.md does not say: ${sentence}`);
});

test('the status is the same when git checks the files out with CRLF', (t) => {
  const { root } = copyExample(t);
  for (const file of filesBelow(root)) fs.writeFileSync(file, read(file).replace(/\r?\n/g, '\r\n'));
  assert.deepEqual(states(deriveFeature(root, 'checkout')), PASSED);
  assert.equal(deriveProject(root).checkpoints.foundation.status, 'passed');
});

test('editing one requirement reopens only the items that depend on it', (t) => {
  const { root, change } = copyExample(t);
  change(`${FEATURE}/requirements.json`, 'after a payment', 'after every payment');

  const nodes = filesBelow(path.join(root, FEATURE)).filter((file) => file.endsWith('.json'))
    .flatMap((file) => JSON.parse(read(file)).nodes ?? []);
  const affected = new Set(['REQ-receipt-m4qa']);
  for (const id of affected) for (const node of nodes) if (node.deps.includes(id)) affected.add(node.id);

  const result = deriveFeature(root, 'checkout');
  const reopened = Object.entries(result.nodes).filter(([, state]) => state !== 'approved').map(([id]) => id);
  assert.deepEqual(reopened.sort(), [...affected].sort());
  assert.ok(reopened.length > 1 && reopened.length < nodes.length);
  assert.deepEqual(states(result),
    { brief: 'not-applicable', structure: 'stale', design: 'blocked', handoff: 'blocked', verified: 'blocked' });
  // The README names them all.
  const readme = read(path.join(EXAMPLE, 'README.md'));
  for (const id of affected) assert.ok(readme.includes(id), `README.md does not name ${id}`);
});

test('editing one source file puts only the checks of the code out of date', (t) => {
  const { root, change } = copyExample(t);
  change('src/checkout/receipt.js', 'Paid', 'Paid in full');
  const result = deriveFeature(root, 'checkout');
  assert.deepEqual(states(result), { ...PASSED, verified: 'stale' });
  assert.deepEqual(result.checkpoints.verified.needs.map(({ id }) => id),
    ['engineering-tests', 'frontend-review', 'ux-verification']);
  assert.ok(Object.values(result.nodes).every((state) => state === 'approved'));
});

// Only the places where a user name can get in: who signed or produced a record, and paths. The name itself may be an
// ordinary word such as "root" or "user".
test('the example names no real person and no place on a disk', () => {
  for (const file of filesBelow(EXAMPLE)) {
    const text = read(file);
    const rel = path.relative(EXAMPLE, file);
    assert.doesNotMatch(text, /[\w.+-]+@[\w-]+\.\w+/, `${rel} has an email address`);
    assert.doesNotMatch(text, /\b[A-Za-z]:[\\/]|\\\\\w|(?<![\w.>-])\/(Users|home|root|tmp|private|var|mnt|opt|srv)\//,
      `${rel} has an absolute path`);
    if (!/[\\/](decisions|evidence)[\\/]/.test(file)) continue;
    const { approver, producer, expires } = JSON.parse(text);
    assert.match((approver ?? producer).id, /^(agent:)?example-(person|lead|reviewer)$/, `${rel} names someone`);
    assert.equal(expires, undefined, `${rel} can expire`);
  }
});
