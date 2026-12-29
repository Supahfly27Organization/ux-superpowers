'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { describeProblem, lint } = require('../scripts/lib/lint.cjs');
const { check } = require('../scripts/lib/lint/api.cjs');
const { assertGrowsInProportion, makeFeature, makeNode } = require('./helpers.cjs');

const REPO = path.join(__dirname, '..');
const API = 'API-pay-aaaa';
const PCMP = 'PCMP-payform-aaaa';
const FORM = 'src/PayForm.tsx';

function setup(t, options) {
  const f = makeFeature(options);
  t.after(f.cleanup);
  return f;
}

/** What this rule finds in the feature, or in the shared files. */
const found = (f, slug = 'checkout') => lint(f.root, slug).filter(({ rule }) => rule === 'api');
const short = (problems) => problems.map(({ severity, id, file, line }) => [severity, id, file, line]);

// ---- The contract of an API node

const PATHS = {
  '/payments': { get: { operationId: 'listPayments' }, post: { operationId: 'pay' }, summary: 'Payments' },
  '/payments/{id}': { get: {} },
  '/refunds': { $ref: '#/components/pathItems/refunds' },
  '/elsewhere': { $ref: 'more.json#/paths/x' },
};
const openapi = (more) => ({
  openapi: '3.0.3', info: { title: 'Payments', version: '1' }, paths: PATHS,
  components: { pathItems: { refunds: { post: {} } } }, ...more,
});
const CONTRACT = 'server/openapi.json';
const point = (operation, file = CONTRACT) => ({ file, operation });

/** A feature with one API node that has this contract, and a contract file. */
function withContract(t, contract, content = openapi(), { file = CONTRACT, ...options } = {}) {
  const f = setup(t, options);
  f.addNodes('handoff.json', [makeNode(API, ['REQ-pay-aaaa'], contract === undefined ? {} : { contract })]);
  if (content !== null) f.write(file, content);
  return f;
}

test('an operation that the contract does not have is an error at the API node', (t) => {
  const f = withContract(t, point('POST /payment'));
  const [problem, ...others] = found(f);
  assert.deepEqual(others, []);
  assert.deepEqual([problem.severity, problem.id, problem.file], ['error', API, `${f.dir}/handoff.json`]);
  assert.match(problem.message, /server\/openapi\.json has no operation "POST \/payment"/);
});

test('an operation is its method and path, with or without an operationId, in 3.0 and 3.1', (t) => {
  for (const version of ['3.0.3', '3.1.1']) {
    const f = withContract(t, undefined, openapi({ openapi: version }));
    for (const operation of ['GET /payments', 'POST /payments', 'GET /payments/{id}', 'POST /refunds', 'get /payments']) {
      f.editNode('handoff.json', API, { contract: point(operation) });
      assert.deepEqual(found(f), [], `${version} ${operation}`);
    }
  }
});

test('a path that refers to another place of the same file is followed, and so are the methods of 3.2', (t) => {
  const f = withContract(t, undefined, openapi({
    openapi: '3.2.0',
    paths: {
      '/a b': { get: {} }, '/plain': { $ref: '#/paths/~1a%20b' }, '/chain': { $ref: '#/components/pathItems/one' },
      '/name': { $ref: '#/components/pathItems/a~1b' }, '/both': { $ref: 'other.json#/x', get: {} },
      '/round': { $ref: '#/paths/~1round' }, '/nowhere': { $ref: '#/components/none' }, '/bad': { $ref: '#/paths/%' },
      '/copy': { additionalOperations: { COPY: {} } },
    },
    components: { pathItems: { one: { $ref: '#/components/pathItems/two' }, two: { get: {} }, 'a/b': { get: {} } } },
  }));
  const severities = (operation) => {
    f.editNode('handoff.json', API, { contract: point(operation) });
    return found(f).map(({ severity }) => severity);
  };
  for (const operation of ['GET /a b', 'GET /plain', 'GET /chain', 'GET /name', 'GET /both', 'COPY /copy']) assert.deepEqual(severities(operation), [], operation);
  for (const operation of ['GET /round', 'GET /nowhere', 'GET /bad', 'POST /chain', 'MOVE /copy']) assert.deepEqual(severities(operation), ['error'], operation);
  assert.deepEqual(severities('POST /both'), ['note']);
});

test('the error says how to write the operation when the contract has it in another form', (t) => {
  const f = withContract(t);
  const messageOf = (operation) => {
    f.editNode('handoff.json', API, { contract: point(operation) });
    const problems = found(f);
    assert.deepEqual(problems.map(({ severity }) => severity), ['error'], operation);
    return problems[0].message;
  };
  assert.match(messageOf('pay'), /"POST \/payments"/);
  assert.match(messageOf('DELETE /payments'), /this path has GET, POST/);
  assert.match(messageOf('GET /payments/{paymentId}'), /"GET \/payments\/\{id\}"/);
  assert.match(messageOf('GET /payments/'), /"GET \/payments"/);
  assert.match(messageOf('GET /api/payments'), /"GET \/payments"/);
  assert.match(messageOf('unknown'), /method and path/);
  // A field of a path that is no method, and names that every object has.
  for (const operation of ['SUMMARY /payments', 'GET /constructor', 'CONSTRUCTOR /payments', 'toString']) messageOf(operation);
});

test('an API node without a contract is no problem, with and without "assumed"', (t) => {
  const f = withContract(t);
  assert.deepEqual(found(f), []);
  f.editNode('handoff.json', API, { assumed: true });
  assert.deepEqual(found(f), []);
  f.editNode('handoff.json', API, { contract: point('GET /payments') });
  assert.deepEqual(found(f), []);
});

test('a contract in another form than {file, operation} is an error', (t) => {
  const f = withContract(t);
  for (const contract of [null, CONTRACT, [], {}, { file: CONTRACT }, { operation: 'GET /payments' },
    { file: ' ', operation: 'GET /payments' }, { file: ['a.json'], operation: 'GET /payments' }, { file: CONTRACT, operation: 3 }]) {
    f.editNode('handoff.json', API, { contract });
    const problems = found(f);
    assert.deepEqual(problems.map(({ severity }) => severity), ['error'], JSON.stringify(contract));
    assert.match(problems[0].message, /"file" and "operation"/);
  }
});

test('a contract file that is missing, outside the project or behind a link out of it is an error', (t) => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'ux contract '));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  const file = path.join(outside, 'openapi.json');
  fs.writeFileSync(file, JSON.stringify(openapi()));
  const f = withContract(t, undefined, null);
  fs.symlinkSync(outside, path.join(f.root, 'linked'), 'junction');
  for (const name of [CONTRACT, 'linked/openapi.json', path.relative(f.root, file), file]) {
    f.editNode('handoff.json', API, { contract: point('GET /payments', name) });
    const problems = found(f);
    assert.deepEqual(problems.map(({ severity }) => severity), ['error'], name);
    assert.match(problems[0].message, /cannot be read/);
  }
});

test('YAML is a note, because the rule cannot read it, but a missing YAML file is an error', (t) => {
  for (const file of ['server/openapi.yaml', 'server/openapi.yml', 'server/contract']) {
    const f = withContract(t, point('GET /payments', file), 'openapi: 3.1.0\npaths: {}\n', { file });
    const [note, ...others] = found(f);
    assert.deepEqual([note.severity, note.id, others], ['note', API, []], file);
    assert.match(note.message, /YAML.*not checked.*JSON/);
  }
  assert.equal(found(withContract(t, point('GET /payments', 'server/openapi.yaml'), null))[0].severity, 'error');
});

test('a file that is no JSON or no OpenAPI is an error, and other versions are a note', (t) => {
  const f = withContract(t, point('GET /payments'));
  const only = (content) => {
    f.write(CONTRACT, content);
    const [problem, ...others] = found(f);
    assert.deepEqual(others, []);
    return problem;
  };
  const broken = only('{ "openapi": "3.0.3", hunter2');
  assert.deepEqual([broken.severity, broken.file], ['error', CONTRACT]);
  assert.match(broken.message, /not valid JSON/);
  assert.doesNotMatch(broken.message, /hunter2/);
  for (const content of ['null', '[]', '3', '{}', { paths: PATHS }, { openapi: 3, paths: PATHS }]) {
    const problem = only(content);
    assert.equal(problem.severity, 'error');
    assert.match(problem.message, /no OpenAPI file/);
  }
  const old = only({ swagger: '2.0', paths: PATHS });
  assert.equal(old.severity, 'note');
  assert.match(old.message, /2\.0.*not checked/);
  // From 3.1 on, a file may have no paths.
  for (const paths of [undefined, null, [], { '/payments': null }]) {
    assert.match(only(openapi({ openapi: '3.1.0', paths })).message, /has no operation "GET \/payments"/);
  }
});

test('a path that is described in another file is a note', (t) => {
  const [note, ...others] = found(withContract(t, point('GET /elsewhere')));
  assert.deepEqual([note.severity, others], ['note', []]);
  assert.match(note.message, /in another file.*not checked/);
});

test('a contract is checked in every type of work and in the project, each in its own run', (t) => {
  for (const changeType of ['greenfield', 'bugfix', 'audit']) {
    assert.equal(found(withContract(t, point('GET /none'), openapi(), { changeType })).length, 1, changeType);
  }
  const f = setup(t);
  f.write(CONTRACT, openapi());
  f.addNodes('components.json', [makeNode('API-shared-aaaa', [], { contract: point('GET /none') })], 'project');
  assert.deepEqual(found(f), []);
  assert.deepEqual(short(found(f, 'project')), [['error', 'API-shared-aaaa', 'docs/ux-superpowers/project/components.json', null]]);
});

// ---- Secrets in component files

// The samples are put together here, so that no scanner takes this file for a leak.
const letters = (count) => 'aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW'.repeat(9).slice(0, count);
const hex = (count) => '3f9a1c7e5b2d8046'.repeat(9).slice(0, count);
const base64Url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const jwt = (payload) => `${base64Url({ alg: 'HS256' })}.${base64Url(payload)}.${letters(43)}`;
const PEM = `-----BEGIN ${'PRIVATE'} KEY-----`;
const PASSWORD = 'n7Rk-pq2';
const STRIPE = `${'sk'}_live_${letters(24)}`;
/** What it is, the line around it and the secret in it. */
const CERTAIN = [
  ['a private key', (secret) => `const key = \`${PEM}\n${secret}\n-----END ${'PRIVATE'} KEY-----\`;`, letters(64)],
  ['a private key in one line', (secret) => `const key = "${PEM}\\n${secret}\\n-----END";`, letters(64)],
  ['an AWS key', (secret) => `const id = '${secret}';`, `${'AKIA'}QZ7WXT2MNB4RLK6P`],
  ['a GitHub token', (secret) => `fetch(url, { headers: { Authorization: 'Bearer ${secret}' } });`, `${'ghp'}_${letters(36)}`],
  ['a GitLab token', (secret) => `// ${secret}`, `${'glpat'}-${letters(20)}`],
  ['a Slack token', (secret) => `const t = '${secret}';`, `${'xoxb'}-271828182845-${letters(24)}`],
  ['a Stripe key', (secret) => `loadStripe('${secret}');`, STRIPE],
  ['an Anthropic key', (secret) => `const k = "${secret}";`, `${'sk'}-ant-api03-${letters(93)}`],
  ['an OpenAI key', (secret) => `const k = "${secret}";`, `${'sk'}-proj-${letters(40)}${'T3Blbk'}FJ${letters(40)}`],
  ['a storage key', (secret) => `const c = 'AccountName=shop;${'Account'}Key=${secret}==';`, letters(86)],
  ['a JWT that may do everything', (secret) => `createClient(url, '${secret}');`, jwt({ role: 'service_role' })],
  ['a password in a URL', (secret) => `fetch('https://shop:${secret}@api.shop.de/orders');`, PASSWORD],
  ['a token in the query of an address', (secret) => `fetch('https://api.shop.de/x?token=${secret}');`, `${'ghp'}_${letters(36)}`],
  ['a password for a server with a short name', (secret) => `const db = 'postgres://app:${secret}@db:5432/app';`, `Kx9!${letters(12)}`],
  ['a password with an encoded character in a URL', (secret) => `fetch('https://shop:${secret}@api.shop.de');`, 'n7Rk%40pq2'],
  ['a password in a database URL', (secret) => `const db = 'postgres://app:${secret}@db.shop.de:5432/orders';`, PASSWORD],
];

/** No six characters of the secret in a row are in what the rule says. */
function assertSilentAbout(secret, problems) {
  const said = JSON.stringify(problems) + problems.map(describeProblem).join('\n');
  // The first letters are the same in all keys of this sort.
  for (let i = 8; i + 6 <= secret.length; i += 1) assert.ok(!said.includes(secret.slice(i, i + 6)), said);
  assert.ok(!said.includes(secret), said);
}

for (const [what, lineWith, secret] of CERTAIN) {
  test(`${what} in a component file is an error at its line, and the message does not repeat it`, (t) => {
    const f = setup(t);
    f.write(FORM, `export const PayForm = () => null;\n\n${lineWith(secret)}\n`);
    const problems = found(f);
    assert.deepEqual(short(problems), [['error', PCMP, FORM, 3]]);
    assertSilentAbout(secret, problems);
  });
}

test('something that only looks like a key is a note', (t) => {
  const f = setup(t);
  for (const [lineWith, secret] of [
    [(value) => `const apiKey = '${value}';`, hex(32)],
    [(value) => `const config = { clientSecret: "${value}" };`, letters(32)],
    [(value) => `const API_TOKEN: string = \`${value}\`;`, letters(24)],
    [(value) => `headers.set('X-Api-Key', '${value}');`, hex(40)],
    [(value) => `<Map accessToken="${value}" />`, letters(40)],
    [(value) => `if (password === '${value}') open();`, 'Sommer2026!'],
    [(value) => `const headers = { Authorization: 'Bearer ${value}' };`, letters(30)],
    [(value) => `const headers = { Authorization: 'Basic ${value}' };`, letters(20)],
    [(value) => `const session = '${value}';`, jwt({ sub: '4711' })],
    [(value) => `const c = { headers: { 'x-api-key': '${value}' } };`, hex(32)],
    [(value) => `f('/x', { headers: { 'Content-Type': 'application/json', 'x-api-key': '${value}' } });`, hex(32)],
    [(value) => `const c = { headers: {'X-Api-Key':'${value}'} };`, hex(32)],
    [(value) => `fetch('/x?page=2&api_key=${value}');`, letters(32)],
    [(value) => `fetch(\`https://api.shop.de/x?token=${value}&page=\${page}\`);`, letters(32)],
    [(value) => `const url = 'smtp://shop:${value}@smtp.shop.de';`, 'Winter2026!'],
    ...['Ihr-Passwort', 'Mot-de-passe', 'My_Password_1', 'Passw0rd-Shop', 'Haus-7-Garten'].map((word) => [(value) => `const url = 'https://shop:${value}@api.shop.de';`, word]),
    [(value) => `const url = 'ftp://shop:${value}@files.shop.de';`, 'kennwort7'],
    [(value) => `const db = 'postgres://app:${value}@localhost:5432/orders';`, PASSWORD],
    [(value) => `const google = '${value}';`, `${'AIza'}${letters(35)}`],
  ]) {
    f.write(FORM, `${lineWith(secret)}\n`);
    const problems = found(f);
    assert.deepEqual(short(problems), [['note', PCMP, FORM, 1]], lineWith(secret));
    assert.match(problems[0].message, /looks like/);
    assertSilentAbout(secret, problems);
  }
});

test('a key under its header is found on the line after "headers", however it is indented', (t) => {
  const f = setup(t);
  for (const indent of ['', '  ', '        ']) {
    f.write(FORM, `const headers = {\n${indent}'x-api-key': '${hex(32)}',\n};\n`);
    assert.deepEqual(short(found(f)), [['note', PCMP, FORM, 2]], JSON.stringify(indent));
  }
});

const x = (count, letter = 'x') => letter.repeat(count);
/** Samples that a form shows, so that people see how a key or an address looks. */
const PLACEHOLDERS = [
  `https://hooks.slack.com/services/T00000000/B00000000/${x(24, 'X')}`, `${'sk'}_live_${x(24)}`, `${'sk'}_test_${x(24, 'X')}`, `${'sk'}_live_YourSecretKeyGoesHere1`,
  `${'ghp'}_${x(36)}`, `github_pat_${x(60)}`, `${'glpat'}-${x(20)}`, `AKIA${x(16, 'X')}`, `${'sk'}-ant-api03-${x(40)}`, `npm_${x(36)}`,
  `${'xoxb'}-000000000000-000000000000-${x(24)}`, `AccountName=x;AccountKey=${x(86)}==`, `${PEM}\\n${x(64)}`,
  `${'ghp'}_1234567890abcdef1234567890abcdef1234`, `${'sk'}_test_1234567890abcdefghijklmn`, `AKIA1234567890ABCDEF`,
  'postgres://postgres:postgres@db:5432/app', 'postgresql://user:password@host:5432/db', 'mongodb://username:yourpassword@host:27017/db',
  'https://username:your-password@proxy.company.com:8080', 'redis://default:changeme@redis:6379', 'docker://alpine:3.19@sha256',
];

test('a placeholder is no secret', (t) => {
  const f = setup(t);
  f.write(FORM, PLACEHOLDERS.map((text) => `<input placeholder="${text}" />\n`).join(''));
  assert.deepEqual(found(f).map(({ line, message }) => `${PLACEHOLDERS[line - 1]} ${message}`), []);
});

const ORDINARY = [
  `const [password, setPassword] = useState('');`,
  `<input type="password" name="password" autoComplete="current-password" id="password-field-2" placeholder="Password" />`,
  `const texts = { password: 'Your password', 'login.password.tooShort': 'At least 12 characters', token: 'errors.token.expired2' };`,
  `t('settings.security.changePassword.step2.title'); const password = 'settings.security.password2';`,
  `const AUTH_TOKEN_KEY = 'shop.auth.token.v1'; const tokenColor = '#0b5fff'; const accentToken = 'color-accent-strong-500';`,
  `const secretQuestion = 'What was the name of your first school in 1998?';`,
  `const apiKey = import.meta.env.VITE_MAPS_KEY; const password2 = form.password; const clientSecret = await response.text();`,
  'const token = `${prefix}-${id}-${Date.now()}`; const authToken = "<your-token-1234567890abcdef>";',
  `const apiKeyHelp = 'https://docs.shop.de/api-key-2026-guide'; const q = { queryKey: ['payments', '${hex(32)}'] };`,
  `<script integrity="sha384-${letters(64)}" />; const etag = '${hex(40)}'; const sha256 = '${hex(64)}';`,
  `import logo from './logo-${hex(8)}.svg'; const id = '0b9f1c52-7f1c-4b7e-9a51-2f6f5f3f8a10';`,
  `.sk-admin-dashboard-card-header-wide-column { color: red } .sk-fading-circle12 {} .token-9f8e7d6c5b4a39281706 {}`,
  `const url = 'https://shop.de:8443/a@b'; const mail = 'https://shop.de/?to=a:b@c.de'; const npm = 'npm:react@19.3.1';`,
  'const u = `https://${user}:${password}@api.shop.de`; const hint = "https://user:password@example.com";',
  `// new URL('https://a:b@shop.de').password is 'b'`,
  `<textarea placeholder="${PEM}" />; const isPem = text.startsWith('${PEM}');`,
  `const image = 'data:image/png;base64,${letters(200)}';`,
  `const example = '${'AKIA'}IOSFODNN7EXAMPLE';`,
];

test('ordinary code gives no alarm', (t) => {
  const f = setup(t);
  f.write(FORM, `${ORDINARY.join('\n')}\n`);
  assert.deepEqual(found(f).map(({ line, message }) => `${ORDINARY[line - 1]} ${message}`), []);
});

test('a key that is meant to be public gives no alarm', (t) => {
  const f = setup(t);
  const lines = [
    `loadStripe('${'pk'}_live_${letters(24)}');`,
    `const firebaseConfig = { apiKey: '${'AIza'}${letters(35)}', authDomain: 'shop.firebaseapp.com' };`,
    `createClient(url, 'sb_publishable_${letters(24)}');`,
    `createClient(url, '${jwt({ role: 'anon' })}');`,
    `mapboxgl.accessToken = '${'pk'}.${base64Url({ u: 'shop' })}.${letters(22)}';`,
    `const publicApiKey = '${hex(32)}'; const recaptchaSiteKey = '${letters(40)}'; const publishableKey = '${letters(30)}';`,
    '-----BEGIN PUBLIC KEY-----', letters(64), '-----END PUBLIC KEY-----',
  ];
  f.write(FORM, `${lines.join('\n')}\n`);
  assert.deepEqual(found(f).map(({ line, message }) => `${lines[line - 1]} ${message}`), []);
});

test('only the listed component files of the run are searched, tests and stories not, and each file once', (t) => {
  const f = setup(t);
  const leak = `loadStripe('${STRIPE}');\n`;
  const quiet = ['src/PayForm.test.tsx', 'src/PayForm.spec.ts', 'src/PayForm.stories.tsx', 'src/__tests__/pay.ts', 'e2e/pay.ts', 'src/__mocks__/pay.ts'];
  for (const file of [...quiet, 'src/other.ts']) f.write(file, leak);
  f.editNode('handoff.json', PCMP, { files: [FORM, ...quiet, 'src/none.ts'] });
  assert.deepEqual(found(f), []);

  f.write(FORM, leak + leak);
  f.addNodes('handoff.json', [makeNode('PCMP-second-aaaa', [], { files: [FORM, `./${FORM}`] })]);
  assert.deepEqual(short(found(f)), [['error', PCMP, FORM, 1], ['error', PCMP, FORM, 2]]);

  assert.deepEqual(found(f, 'project'), []);
  f.addNodes('components.json', [makeNode('PCMP-shared-aaaa', [], { files: ['src/other.ts'] })], 'project');
  assert.deepEqual(short(found(f, 'project')), [['error', 'PCMP-shared-aaaa', 'src/other.ts', 1]]);
});

test('one line is reported once, at the worse severity', (t) => {
  const f = setup(t);
  f.write(FORM, `const token = '${letters(32)}'; const apiKey = '${STRIPE}';\n`);
  assert.deepEqual(short(found(f)), [['error', PCMP, FORM, 1]]);
});

test('awkward text takes time in proportion to its size', async (t) => {
  const node = { ...makeNode(PCMP), scope: 'feature', data: { files: ['a.ts'] } };
  const run = (text) => () => check({ slug: 'checkout', nodes: new Map([[PCMP, node]]), readText: () => text });
  for (const part of ['sk-', 'a://b:', 'a', 'eyJ', 'eyJa.', 'token', 'token=', 'token "', `apiKey='`, "token: 'x", '?token=', PEM, ' ', '\n', 'Bearer ']) {
    const text = (size) => part.repeat(Math.ceil(size / part.length));
    await assertGrowsInProportion(t, JSON.stringify(part), run(text(100_000)), run(text(200_000)), 150);
  }
});

test('the examples have no problems of this rule', () => {
  for (const example of fs.readdirSync(path.join(REPO, 'examples'))) {
    const root = path.join(REPO, 'examples', example);
    for (const owner of ['project', ...fs.readdirSync(path.join(root, 'docs/ux-superpowers/features'))]) {
      assert.deepEqual(lint(root, owner).filter(({ rule }) => rule === 'api'), [], `${example} ${owner}`);
    }
  }
});
