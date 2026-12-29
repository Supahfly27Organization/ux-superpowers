'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { deriveFeature, deriveProject } = require('../scripts/lib/derive.cjs');
const { describeProblem, isError, lint } = require('../scripts/lib/lint.cjs');

const EXAMPLES = path.join(__dirname, '..', 'examples');
const EXAMPLE = path.join(EXAMPLES, 'checkout');
/**
 * A redesign from the old screen to checked React code, and the audit that found what was wrong. Its own tests need packages, so
 * they run only in .github/workflows/web.yml.
 */
const BOOKING = path.join(EXAMPLES, 'room-booking');
const FEATURE = 'docs/ux-superpowers/features/checkout';
const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');

const filesBelow = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && !/[\\/](node_modules|dist)([\\/]|$)/.test(entry.parentPath))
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

const status = (root, feature) => spawnSync(process.execPath, [UX, 'status', feature], { cwd: root, encoding: 'utf8' });

test('the examples are what their READMEs say: everything passed', () => {
  const all = [
    [EXAMPLE, 'checkout', PASSED, /Next: nothing is open/, 0, []],
    [BOOKING, 'book-a-room', PASSED, /Next: settle the open findings above/, 19, ['FND-book-a-room-psuh', 'FND-book-a-room-iuo6']],
  ];
  for (const [root, feature, expected, next, open, left] of all) {
    const result = deriveFeature(root, feature);
    assert.deepEqual(states(result), expected, feature);
    assert.deepEqual(result.problems, [], feature);
    assert.deepEqual(result.invalid, [], feature);
    assert.equal(deriveProject(root).checkpoints.foundation.status, 'passed', feature);
    const shown = status(root, feature);
    assert.equal(shown.status, 0, shown.stderr);
    assert.match(shown.stdout, next);
    assert.equal(shown.stdout.match(/^  - FND-\S+, minor /gm)?.length ?? 0, open, feature);
    // Only what a person decided to leave may be serious, and the README of the example names it.
    const serious = [...shown.stdout.matchAll(/^  - (FND-\S+), (?:major|critical) /gm)].map(([, id]) => id);
    assert.deepEqual(serious, left, feature);
    const [, leftOnes = ''] = shown.stdout.split('left as they are (wont-fix)');
    for (const id of left) {
      assert.ok(leftOnes.includes(id), id);
      assert.ok(read(path.join(root, 'README.md')).includes(id), id);
    }
  }
});

test('the audit of the booking example has nothing open', () => {
  const { problems, invalid } = deriveFeature(BOOKING, 'app-check');
  assert.deepEqual([problems, invalid], [[], []]);
  assert.match(status(BOOKING, 'app-check').stdout, /Next: nothing is open/);
});

// Whoever adds a rule that the example breaks extends the example.
test('no rule of ux lint finds an error in the examples', () => {
  for (const [root, owner] of [[EXAMPLE, 'checkout'], [EXAMPLE, 'project'], [BOOKING, 'book-a-room'], [BOOKING, 'app-check'], [BOOKING, 'project']]) {
    assert.deepEqual(lint(root, owner).filter(isError).map(describeProblem), [], owner);
  }
});

test('in the booking example, each acceptance criterion has a browser test with its tag', () => {
  const { nodes } = JSON.parse(read(path.join(BOOKING, 'docs/ux-superpowers/features/book-a-room/handoff.json')));
  const criteria = nodes.filter(({ kind }) => kind === 'AC').map(({ id }) => id);
  const tests = filesBelow(path.join(BOOKING, 'e2e')).filter((file) => file.endsWith('.spec.ts')).map(read).join('\n');
  const tags = [...tests.matchAll(/tag: '@(AC-[a-z0-9-]+)'/g)].map(([, id]) => id);
  assert.ok(criteria.length > 0);
  assert.deepEqual([...new Set(tags)].sort(), [...criteria].sort());
});

test('the booking example pins its versions, and holds no lockfile and nothing that was built or installed', () => {
  const { dependencies, devDependencies } = JSON.parse(read(path.join(BOOKING, 'package.json')));
  for (const [name, version] of Object.entries({ ...dependencies, ...devDependencies })) {
    assert.match(version, /^\d+\.\d+\.\d+$/, name);
  }
  // Asks git, because someone may have run the example in place, and what git ignores does no harm.
  const { status: code, stdout } = spawnSync('git', ['ls-files', '--', 'examples'], { cwd: path.join(EXAMPLES, '..'), encoding: 'utf8' });
  const files = code === 0 ? stdout.split('\n') : []; // Nothing to ask in a copy without git.
  const unwanted = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|node_modules|dist|test-results|\.ux-superpowers)(\/|$)/;
  assert.deepEqual(files.filter((file) => unwanted.test(file)), []);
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
  const booking = read(path.join(BOOKING, 'README.md')).replace(/\s+/g, ' ');
  for (const sentence of ['**The approvals are samples.** No person approved anything.', '**The reviews really took place.**', 'Nineteen small findings are still open', '**Two larger findings were left as they are on purpose.**']) {
    assert.ok(booking.includes(sentence), `README.md of the booking example does not say: ${sentence}`);
  }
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

test('the code of the checkout example escapes the texts of a ticket', async () => {
  // As a data address, because the example has no package.json that says that its files are modules.
  const { ticketList } = await import(`data:text/javascript,${encodeURIComponent(read(path.join(EXAMPLE, 'src/checkout/tickets.js')))}`);
  const html = ticketList([{ name: '<img src=x onerror="a()">', when: "8 o'clock", place: 'Row 7 & 8', cents: 1400 }]);
  assert.deepEqual(html.match(/<\/?\w+/g), ['<ul', '<li', ...Array(4).fill(['<span', '</span']).flat(), '</li', '</ul']);
  for (const text of ['&#60;img src=x onerror=&#34;a()&#34;&#62;', '8 o&#39;clock', 'Row 7 &#38; 8', '14.00 EUR']) assert.ok(html.includes(text), text);
});

// Only the places where a user name can get in: who signed or produced a record, and paths. The name itself may be an
// ordinary word such as "root" or "user".
/** Who made the records of an example: made-up people, and in the booking example roles and the IDs of the agents that did the work. */
const NAMES = new Map([
  [EXAMPLE, /^(agent:)?example-(person|lead|reviewer)$/],
  [BOOKING, /^(example-person|agent:ux-lead|a[0-9a-f]{16}|)$/], // The author of the code recorded its own tests without an ID.
]);
test('the examples name no real person and no place on a disk', () => {
  for (const [root, names] of NAMES) {
    for (const file of filesBelow(root).filter((one) => /\.(json|md|html|css|cjs|js|tsx?)$/.test(one))) {
      const text = read(file);
      const rel = path.relative(root, file);
      assert.doesNotMatch(text, /[\w.+-]+@[\w-]+\.\w+/, `${rel} has an email address`);
      assert.doesNotMatch(text, /\b[A-Za-z]:[\\/]|\\\\\w|(?<![\w.>-])\/(Users|home|root|tmp|private|var|mnt|opt|srv)\//,
        `${rel} has an absolute path`);
      if (!/[\\/](decisions|evidence)[\\/]/.test(file)) continue;
      const { approver, producer, expires } = JSON.parse(text);
      assert.match((approver ?? producer).id, names, `${rel} names someone`);
      assert.equal(expires, undefined, `${rel} can expire`);
    }
  }
});
