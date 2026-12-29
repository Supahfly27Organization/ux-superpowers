'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const stackModule = require('../scripts/lib/stack.cjs');
const { assertGrowsInProportion, makeProject, quickest } = require('./helpers.cjs');

const { AT_START, BY_HAND, detectStacks, profileOf, scanStacks } = stackModule;
const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');
const REACT_VITE = { dependencies: { react: '^19.0.0' }, devDependencies: { vite: '^8.0.0' } };

function setup(t, files) {
  const project = makeProject(files);
  t.after(project.cleanup);
  return project;
}
const kinds = (root) => detectStacks(root).map(({ folder, framework }) => [folder, framework]);
/** The only stack of a project whose package.json has this content. */
function stackOf(t, content) {
  const stacks = detectStacks(setup(t, { 'package.json': content }).root);
  assert.equal(stacks.length, 1);
  return stacks[0];
}

test('the React client in a .NET solution is found, and the server is not', (t) => {
  const p = setup(t, {
    'Shop.sln': '', 'Server/Server.csproj': '<Project Sdk="Microsoft.NET.Sdk.Web"/>',
    'Server/bin/Debug/package.json': { dependencies: { react: '19.0.0' } },
    'client/package.json': REACT_VITE,
  });
  assert.deepEqual(kinds(p.root), [['client', 'react-vite']]);
});

test('a client three folders deep is found, and a package without a UI framework is not a stack', (t) => {
  const p = setup(t, {
    'package.json': { devDependencies: { eslint: '^10.0.0' } },
    'src/Shop.Web/ClientApp/package.json': REACT_VITE,
    'src/Shop.Api/package.json': { dependencies: { express: '^5.0.0' } },
  });
  assert.deepEqual(kinds(p.root), [['src/Shop.Web/ClientApp', 'react-vite']]);
});

test('a version range without an installed package is not resolved', (t) => {
  const p = setup(t, {
    'package.json': REACT_VITE,
    'node_modules/react/package.json': { version: '19.2.9' },
    'node_modules/vite/package.json': '{ broken',
  });
  assert.deepEqual(detectStacks(p.root)[0].versions, {
    react: { value: '^19.0.0', resolved: '19.2.9' }, vite: { value: '^8.0.0', resolved: null },
  });
});

test('Next.js and React Native are "other", with a sentence that no profile exists yet', (t) => {
  for (const [name, dependencies] of [
    ['Next.js', { react: '^19.0.0', next: '^16.0.0' }],
    ['React Native', { react: '^19.0.0', 'react-dom': '^19.0.0', 'react-native': '^0.89.0' }],
    ['React Native', { react: '^19.0.0', expo: '^58.0.0' }],
  ]) {
    const stack = stackOf(t, { dependencies, devDependencies: { vite: '^8.0.0' } });
    assert.equal(stack.framework, 'other');
    const { file, note } = profileOf(stack);
    assert.equal(file, null);
    assert.match(note, new RegExp(`^There is no profile for ${name} yet\\.`));
  }
});

test('React without Vite as its own build is "react-other", and only the React part of the profile holds', (t) => {
  for (const content of [
    { dependencies: { react: '^18.0.0', 'react-scripts': '5.0.1' } },
    { dependencies: { react: '^18.0.0' }, devDependencies: { webpack: '^5.0.0', vite: '^8.0.0', vitest: '^5.0.0' } },
    { dependencies: { react: '^19.0.0' }, devDependencies: { '@react-router/dev': '^8.0.0', vite: '^8.0.0' } },
    { dependencies: { react: '^19.0.0' } },
  ]) {
    const stack = stackOf(t, content);
    assert.equal(stack.framework, 'react-other', JSON.stringify(content));
    assert.match(profileOf(stack).note, /only what .* says about React/);
    assert.ok(fs.existsSync(profileOf(stack).file));
  }
  // It is moving to Vite: a script starts it.
  const moving = { dependencies: { react: '^18.0.0' }, devDependencies: { webpack: '^5.0.0', vite: '^8.0.0' }, scripts: { dev: 'vite' } };
  assert.equal(stackOf(t, moving).framework, 'react-vite');
});

test('another framework wins over React that only a tool needs, and Preact is not React', (t) => {
  const vite = { vite: '^8.0.0' };
  assert.equal(stackOf(t, { dependencies: { vue: '^3.5.0' }, devDependencies: { react: '^19.0.0', ...vite } }).framework, 'other');
  assert.equal(stackOf(t, { dependencies: { react: '^19.0.0' }, devDependencies: { vue: '^3.5.0', ...vite } }).framework, 'react-vite');
  const preact = stackOf(t, { dependencies: { react: 'npm:@preact/compat@^18.0.0' }, devDependencies: vite });
  assert.equal(preact.framework, 'other');
  assert.match(profileOf(preact).note, /Preact/);
});

test('a stack names the packages of the project for each topic, with their versions, and its scripts', (t) => {
  const stack = stackOf(t, {
    scripts: { dev: 'vite', lint: 'oxlint', broken: 5 },
    dependencies: { react: '^17.0.2', 'react-router-dom': '^5.3.0', redux: '^4.0.0', lodash: '^4.0.0' },
    devDependencies: { vite: '^4.2.1', typescript: '~4.9.0', sass: '^1.60.0', vitest: '^0.29.8', oxlint: '^1.0.0' },
  });
  const ranges = {
    react: '^17.0.2', vite: '^4.2.1', typescript: '~4.9.0', 'react-router-dom': '^5.3.0', redux: '^4.0.0', sass: '^1.60.0',
    vitest: '^0.29.8', oxlint: '^1.0.0',
  };
  assert.deepEqual(stack, {
    folder: '.', framework: 'react-vite',
    versions: Object.fromEntries(Object.entries(ranges).map(([name, value]) => [name, { value, resolved: null }])),
    router: ['react-router-dom'], state: ['redux'], styling: ['sass'], tests: ['vitest'], linter: ['oxlint'],
    scripts: { dev: 'vite', lint: 'oxlint' },
  });
  assert.equal(Object.keys(stack.versions)[0], 'react');
});

test('each client of a monorepo is a stack, with the tools that the root lists for all', (t) => {
  const p = setup(t, {
    'package.json': { workspaces: ['apps/*', 'packages/*'], devDependencies: { eslint: '^10.0.0', typescript: '^7.0.0', vite: '^8.0.0' } },
    'node_modules/react/package.json': { version: '19.3.1' },
    'apps/web/package.json': { dependencies: { react: 'catalog:' }, devDependencies: { typescript: '^5.0.0' } },
    'apps/web/vite.config.ts': '',
    'apps/shop/package.json': { dependencies: { react: '^19.0.0', next: '^16.0.0' } },
    'packages/ui/package.json': { peerDependencies: { react: '>=18' } },
    'packages/money/package.json': {},
  });
  assert.deepEqual(kinds(p.root), [['apps/shop', 'other'], ['apps/web', 'react-vite'], ['packages/ui', 'react-other']]);
  const [, web, ui] = detectStacks(p.root);
  assert.deepEqual(web.linter, ['eslint']);
  assert.deepEqual(web.versions.react, { value: 'catalog:', resolved: '19.3.1' });
  assert.equal(web.versions.typescript.value, '^5.0.0'); // Its own, not that of the root.
  assert.equal(web.versions.vite.value, '^8.0.0');
  assert.equal(ui.versions.react.value, '>=18');
});

test('the clients of a workspace below the root are found', (t) => {
  const p = setup(t, {
    'frontend/package.json': { workspaces: ['apps/*'], ...REACT_VITE },
    'frontend/apps/web/package.json': REACT_VITE,
    'frontend/apps/admin/package.json': { dependencies: { react: '^19.0.0', next: '^16.0.0' } },
    'tools/package.json': { devDependencies: { react: '^19.0.0' } }, 'tools/pnpm-workspace.yaml': 'packages: [apps/*]',
    'tools/apps/shop/package.json': REACT_VITE,
    'plain/package.json': REACT_VITE, 'plain/example/package.json': REACT_VITE,
  });
  assert.deepEqual(kinds(p.root), [
    ['frontend', 'react-vite'], ['plain', 'react-vite'], ['tools', 'react-other'],
    ['frontend/apps/admin', 'other'], ['frontend/apps/web', 'react-vite'], ['tools/apps/shop', 'react-vite'],
  ]);
});

test('the clients of a workspace at the deepest level are found, and a plain folder there still ends the search', (t) => {
  const p = setup(t, {
    'src/teams/shop/web/package.json': { workspaces: ['apps/*'] }, 'src/teams/shop/web/apps/till/package.json': REACT_VITE,
    'src/teams/shop/pnpm/pnpm-workspace.yaml': 'packages: [clients/*]', 'src/teams/shop/pnpm/clients/back/package.json': REACT_VITE,
    'src/teams/shop/plain/apps/till/package.json': REACT_VITE,
  });
  assert.deepEqual(kinds(p.root), [['src/teams/shop/pnpm/clients/back', 'react-vite'], ['src/teams/shop/web/apps/till', 'react-vite']]);
  assert.equal(scanStacks(p.root).isPartial, false);
});

test('a pnpm-workspace.yaml that holds only settings makes no workspace', (t) => {
  const p = setup(t, {
    'client/package.json': REACT_VITE, 'client/pnpm-workspace.yaml': 'onlyBuiltDependencies:\n  - esbuild\n# packages: none\n',
    'client/e2e/samples/demo/package.json': REACT_VITE,
    'quoted/package.json': REACT_VITE, 'quoted/pnpm-workspace.yaml': '\uFEFF"packages" :\r\n  - "apps/*"\r\n', 'quoted/apps/shop/package.json': REACT_VITE,
  });
  assert.deepEqual(kinds(p.root).map(([folder]) => folder), ['client', 'quoted', 'quoted/apps/shop']);
});

test('damaged and strange package.json files are survived, and the command names the damaged one', (t) => {
  const p = setup(t, {
    'docs/ux-superpowers/config.json': { schema: 'ux/config@1' },
    'package.json': 'null', 'a/package.json': '{ broken', 'b/package.json': {}, 'c/package.json': '[]', 'd/package.json': '"react"',
    'e/package.json': { dependencies: null, devDependencies: 'react', scripts: 'x' },
    'f/package.json': { dependencies: ['react'] },
    'g/package.json': { dependencies: { react: {} }, scripts: null },
    'h/package.json': `\uFEFF${JSON.stringify(REACT_VITE)}`,
    'i/package.json/readme.txt': 'a folder with this name',
  });
  assert.deepEqual(kinds(p.root), [['g', 'react-other'], ['h', 'react-vite']]);
  assert.equal(detectStacks(p.root)[0].versions.react.value, null);
  const { stdout, status } = spawnSync(process.execPath, [UX, 'stack'], { cwd: p.root, encoding: 'utf8' });
  assert.equal(status, 0);
  assert.match(stdout, /a\/package\.json.*cannot be read/);
});

test('no link is followed out of the project, and a loop of links ends', (t) => {
  const outside = setup(t, { 'app/package.json': REACT_VITE, 'react/package.json': { version: '99.0.0' } });
  const p = setup(t, {
    'client/package.json': REACT_VITE, 'client/node_modules/.keep': '',
    'store/vite/package.json': { version: '8.4.6' },
  });
  const link = (target, rel) => fs.symlinkSync(target, path.join(p.root, rel), 'junction');
  link(path.join(outside.root, 'app'), 'linked');
  link(p.root, 'client/again');
  link(path.join(outside.root, 'react'), 'client/node_modules/react');
  link(path.join(p.root, 'store/vite'), 'client/node_modules/vite'); // As pnpm does it.
  assert.deepEqual(kinds(p.root), [['client', 'react-vite']]);
  const { react, vite } = detectStacks(p.root)[0].versions;
  assert.equal(react.resolved, null);
  assert.equal(vite.resolved, '8.4.6');
});

test('the version of a package that is a link out of the project is not known, and never that of another copy above it', (t) => {
  const outside = setup(t, { 'react/package.json': { version: '99.0.0' } });
  const p = setup(t, {
    'node_modules/react/package.json': { version: '18.3.1' }, 'node_modules/vite/package.json': { version: '8.4.6' },
    'client/package.json': REACT_VITE, 'client/node_modules/vite/package.json': '{ broken',
  });
  fs.symlinkSync(path.join(outside.root, 'react'), path.join(p.root, 'client/node_modules/react'), 'junction');
  const { react, vite } = detectStacks(p.root)[0].versions;
  assert.deepEqual([react.resolved, vite.resolved], [null, null]);
  const { stdout } = spawnSync(process.execPath, [UX, 'stack'], { cwd: p.root, encoding: 'utf8' });
  assert.doesNotMatch(stdout, /not installed/); // It is, but nobody knows which version.
});

test('a package.json that is a link out of the project is not read', (t) => {
  const outside = setup(t, { 'package.json': REACT_VITE });
  const p = setup(t, { 'client/index.html': '' });
  try {
    fs.symlinkSync(path.join(outside.root, 'package.json'), path.join(p.root, 'client/package.json'), 'file');
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('this account may not make links to files');
    throw error;
  }
  assert.deepEqual(kinds(p.root), []);
});

test('versions of a workspace above the project are found, also behind the links of pnpm', (t) => {
  const p = setup(t, {
    'node_modules/.pnpm/react@19.3.1/node_modules/react/package.json': { version: '19.3.1' },
    'apps/web/package.json': REACT_VITE, 'apps/web/node_modules/.keep': '',
  });
  fs.symlinkSync(path.join(p.root, 'node_modules/.pnpm/react@19.3.1/node_modules/react'),
    path.join(p.root, 'apps/web/node_modules/react'), 'junction');
  assert.equal(detectStacks(path.join(p.root, 'apps/web'))[0].versions.react.resolved, '19.3.1');
});

test('the result is the same each time: nearest folders first, then by name', (t) => {
  const p = setup(t, Object.fromEntries(['b/', 'a/web/', '', 'B2/'].map((folder) => [`${folder}package.json`, REACT_VITE])));
  assert.deepEqual(kinds(p.root).map(([folder]) => folder), ['.', 'B2', 'b', 'a/web']);
  assert.deepEqual(detectStacks(p.root), detectStacks(p.root));
});

test('a project without a package.json has no stacks, and neither has a folder that does not exist', (t) => {
  const p = setup(t, { 'Shop.sln': '' });
  assert.deepEqual(detectStacks(p.root), []);
  assert.deepEqual(detectStacks(path.join(p.root, 'nowhere')), []);
});

test('a search that ends early says so, and has seen the nearest folders', (t) => {
  const p = setup(t, { 'a/deep/er/package.json': REACT_VITE, 'b/package.json': REACT_VITE });
  const { stacks, isPartial } = scanStacks(p.root, { ...BY_HAND, maxFolders: 3 });
  assert.deepEqual([stacks.map(({ folder }) => folder), isPartial], [['b'], true]);
  assert.equal(scanStacks(p.root).isPartial, false);
  const late = scanStacks(p.root, { ...BY_HAND, maxMs: 0 });
  assert.deepEqual([late.stacks, late.isPartial], [[], true]);
  const root = setup(t, { 'package.json': REACT_VITE }).root;
  assert.equal(scanStacks(root, { ...BY_HAND, maxMs: 0 }).stacks.length, 1); // The first folder is always searched.
});

test('ux stack searches longer and further than the search that starts a session', (t) => {
  const p = setup(t, { 'docs/ux-superpowers/config.json': { schema: 'ux/config@1' }, 'client/package.json': REACT_VITE });
  const limits = [];
  t.mock.method(stackModule, 'scanStacks', (root, options) => {
    limits.push(options);
    return { stacks: [], unreadable: [], isPartial: false };
  });
  delete require.cache[require.resolve('../scripts/commands/stack.cjs')];
  require('../scripts/commands/stack.cjs').stackCommand({ root: p.root, options: {} });
  delete require.cache[require.resolve('../scripts/commands/stack.cjs')];
  assert.deepEqual(limits, [BY_HAND]);
  assert.ok(BY_HAND.maxMs >= 10 * AT_START.maxMs && BY_HAND.maxFolders > AT_START.maxFolders);
});

/** How often fs looks at a file or folder while run() works. */
function countLooks(t, run) {
  const mocks = [[fs, 'existsSync'], [fs, 'readFileSync'], [fs, 'realpathSync'], [fs.realpathSync, 'native']]
    .map(([owner, name]) => t.mock.method(owner, name));
  run();
  const looks = mocks.reduce((sum, { mock }) => sum + mock.callCount(), 0);
  for (const { mock } of mocks) mock.restore();
  return looks;
}

test('many clients with the same packages do not multiply the work', (t) => {
  const tools = ['typescript', 'eslint', 'vitest', 'react-router-dom', 'zustand', 'tailwindcss', 'msw', 'cypress'];
  const versions = Object.fromEntries(tools.map((name) => [name, '^1.0.0']));
  const monorepo = (clients, isInstalled) => {
    const files = { 'package.json': { workspaces: ['packages/*'] } };
    for (let i = 0; i < clients; i += 1) {
      files[`packages/p${i}/package.json`] = { ...REACT_VITE, dependencies: { react: '^19.0.0', ...versions } };
    }
    for (const name of isInstalled ? ['react', 'vite', ...tools] : []) files[`node_modules/${name}/package.json`] = { version: '1.2.3' };
    return setup(t, files).root;
  };
  for (const isInstalled of [true, false]) {
    const [few, many] = [monorepo(10, isInstalled), monorepo(50, isInstalled)];
    const more = countLooks(t, () => detectStacks(many)) - countLooks(t, () => detectStacks(few));
    // Each client more costs its own package.json and node_modules, and not again every package at every level.
    assert.ok(more <= 40 * 3, `${more} more looks for 40 more clients, installed: ${isInstalled}`);
    const { versions: found } = detectStacks(many).at(-1);
    assert.equal(Object.keys(found).length, 10);
    assert.ok(Object.values(found).every(({ resolved }) => resolved === (isInstalled ? '1.2.3' : null)));
  }
});

test('a client finds its own installed version before that of the root', (t) => {
  const p = setup(t, {
    'package.json': {}, 'node_modules/react/package.json': { version: '19.3.1' }, 'node_modules/vite/package.json': { version: '8.4.6' },
    'a/package.json': REACT_VITE, 'a/node_modules/react/package.json': { version: '18.3.1' },
    'b/package.json': REACT_VITE,
  });
  const installed = detectStacks(p.root).map(({ versions }) => [versions.react.resolved, versions.vite.resolved]);
  assert.deepEqual(installed, [['18.3.1', '8.4.6'], ['19.3.1', '8.4.6']]);
});

test('a package.json with very many dependencies is read quickly', async (t) => {
  const others = Object.fromEntries(Array.from({ length: 100000 }, (_, i) => [`package-${i}`, '1']));
  const { root } = setup(t, { 'package.json': { ...REACT_VITE, dependencies: { ...others, react: '^19.0.0' } } });
  assert.equal(detectStacks(root)[0].framework, 'react-vite');
  const reading = await quickest(() => JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')));
  const all = await quickest(() => detectStacks(root));
  t.diagnostic(`100,000 dependencies: ${all} ms, of which reading takes ${reading} ms`);
  assert.ok(all < 50 + 4 * reading, `${all} ms, but reading the file takes only ${reading} ms`);
});

test('a large repository is searched quickly', async (t) => {
  const repository = (folders) => {
    const files = { 'client/package.json': REACT_VITE };
    for (let i = 0; i < folders; i += 1) files[`src/area${i % 20}/part${i}/file.cs`] = '';
    return setup(t, files).root;
  };
  const [small, large] = [repository(400), repository(800)];
  await assertGrowsInProportion(t, '800 folders', () => detectStacks(small), () => detectStacks(large), 400);
});

test('ux stack shows the stacks for people and as JSON', (t) => {
  const p = setup(t, {
    'docs/ux-superpowers/config.json': { schema: 'ux/config@1' },
    'client/package.json': { ...REACT_VITE, scripts: { build: 'tsc \u001b[31m&& vite build' } },
    'client/node_modules/react/package.json': { version: '19.3.1' },
    'shop/package.json': { dependencies: { next: '^16.0.0' } },
  });
  const run = (...args) => spawnSync(process.execPath, [UX, 'stack', ...args], { cwd: p.root, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(run('--json').stdout), detectStacks(p.root));
  const { stdout, status } = run();
  assert.equal(status, 0);
  assert.match(stdout, /^client: React with Vite$/m);
  assert.match(stdout, /react \^19\.0\.0, installed: 19\.3\.1/);
  assert.match(stdout, /vite \^8\.0\.0, no installed version found/);
  assert.match(stdout, /build: tsc \[31m&& vite build/);
  assert.match(stdout, /profiles\/react-vite\/README\.md/);
  assert.match(stdout, /^shop: Next\.js$/m);
  assert.match(stdout, /There is no profile for Next\.js yet/);
  fs.writeFileSync(path.join(p.root, 'client/package.json'), '{ broken');
  const damaged = run('--json');
  assert.deepEqual(JSON.parse(damaged.stdout).map(({ folder }) => folder), ['shop']);
  assert.match(damaged.stderr, /^client\/package\.json was left out/);
  fs.rmSync(path.join(p.root, 'client/package.json'));
  fs.rmSync(path.join(p.root, 'shop/package.json'));
  assert.match(run().stdout, /No UI framework was found/);
});
