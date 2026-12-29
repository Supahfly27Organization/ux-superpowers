'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { realPath, toRel } = require('./paths.cjs');
const { DEPENDENCIES, packageVersion, parsePackage } = require('./web-tools.cjs');

// Which UI frameworks a project uses, and in which folders. This reads package.json files and starts nothing.

/** Frameworks that bring their own build or platform. They come before React, because they list it as well. */
const PLATFORMS = [
  ['next', 'Next.js', 'other'],
  ['react-native', 'React Native', 'other'],
  ['expo', 'React Native', 'other'],
  ['astro', 'Astro', 'other'],
  ['@react-router/dev', 'React Router as a framework', 'react-other'],
  ['@remix-run/react', 'Remix', 'react-other'],
  ['@tanstack/react-start', 'TanStack Start', 'react-other'],
  ['gatsby', 'Gatsby', 'react-other'],
];
const LIBRARIES = [
  ['@angular/core', 'Angular', 'other'],
  ['nuxt', 'Nuxt', 'other'],
  ['vue', 'Vue', 'other'],
  ['svelte', 'Svelte', 'other'],
  ['solid-js', 'Solid', 'other'],
  ['preact', 'Preact', 'other'],
  ['react', 'React', 'react-other'],
];
const REACT_VITE = 'react-vite';
/** Builds that a project can have beside a Vite that only its tests need. */
const OTHER_BUILDS = ['react-scripts', 'webpack', '@rspack/core', '@rsbuild/core', 'parcel'];
/** Packages that change which rules hold. */
const BASICS = [...OTHER_BUILDS, 'vite', 'typescript', 'babel-plugin-react-compiler'];

/** The packages that are looked for in each topic. An empty topic means: none of these, not: nothing is there. */
const TOPICS = {
  router: ['react-router', 'react-router-dom', '@tanstack/react-router', 'wouter', '@reach/router', '@angular/router', 'vue-router',
    'expo-router', '@react-navigation/native'],
  state: ['redux', '@reduxjs/toolkit', 'react-redux', 'zustand', 'jotai', 'mobx', 'valtio', 'recoil', 'xstate', '@tanstack/react-query',
    'react-query', 'swr', '@apollo/client', 'urql', 'react-relay', 'pinia', 'vuex', '@ngrx/store'],
  styling: ['tailwindcss', 'sass', 'less', 'styled-components', '@emotion/react', '@vanilla-extract/css', '@pandacss/dev', 'unocss',
    '@mui/material', 'antd', '@chakra-ui/react', '@mantine/core', '@fluentui/react-components', '@radix-ui/themes', 'bootstrap',
    'react-bootstrap', 'react-aria-components', '@headlessui/react'],
  tests: ['vitest', 'jest', 'mocha', '@testing-library/react', 'enzyme', '@playwright/test', 'playwright', '@axe-core/playwright',
    'cypress', 'msw', 'storybook'],
  linter: ['eslint', 'oxlint', '@biomejs/biome', 'tslint', 'standard', 'xo'],
};

/** Only these are looked up, however many packages a file lists. */
const KNOWN = [...PLATFORMS, ...LIBRARIES].map(([name]) => name).concat(BASICS, ...Object.values(TOPICS));

/** Clients are often a few folders deep, as in src/Shop.Web/ClientApp. A workspace counts from its own folder. */
const MAX_DEPTH = 4;
/**
 * An end for enormous repositories and slow disks. The nearest folders come first, so clients are rarely behind it.
 * At the start of a session a person waits for the hook. Who types the command wants the answer.
 */
const AT_START = { maxFolders: 5000, maxMs: 300 };
const BY_HAND = { maxFolders: 100_000, maxMs: 30_000 };
/** Results of builds, installed packages and samples for tests: a package.json in them is no client of the project. */
const SKIPPED = new Set(['node_modules', 'bin', 'obj', 'dist', 'build', 'out', 'target', 'vendor', 'coverage', 'fixtures', '__fixtures__']);

const PROFILE = path.join(__dirname, '..', '..', 'profiles', REACT_VITE, 'README.md').split(path.sep).join('/');

const PNPM = 'pnpm-workspace.yaml';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The known packages that a package.json lists in these fields, as {name: range}. A range that is no text is null. */
function listed(content, fields = DEPENDENCIES) {
  const lists = fields.map((field) => content[field]).filter(isObject);
  const rangeIn = (name) => lists.find((list) => Object.hasOwn(list, name))?.[name];
  return new Map(KNOWN.map((name) => [name, rangeIn(name)]).filter(([, range]) => range !== undefined)
    .map(([name, range]) => [name, typeof range === 'string' ? range : null]));
}

/** Preact is often installed under the name of React. */
const isPreact = (range) => /^npm:(?:@preact\/compat|preact)\b/.test(range ?? '');

/** The framework of one package.json, as [package, title, framework], or undefined. */
function findFramework(content) {
  const all = listed(content);
  // A shared library of components lists React only as something that its user brings.
  const peers = listed(content, ['peerDependencies']);
  const found = PLATFORMS.find(([name]) => all.has(name))
    // Tools such as Storybook need React in a project that is written in something else.
    ?? LIBRARIES.find(([name]) => listed(content, ['dependencies']).has(name))
    ?? LIBRARIES.find(([name]) => all.has(name))
    ?? (peers.has('react') ? LIBRARIES.at(-1) : undefined);
  return found?.[0] === 'react' && isPreact(all.get('react')) ? ['react', 'Preact', 'other'] : found;
}

const startsVite = (scripts) => Object.values(scripts).some((command) => /(?:^|[\s&;|])vite(?=$|[\s&;|])/.test(command));

/** The stack of one folder, or null. `shared` is what the package.json files above it list. */
function describeStack({ rel, folder, names, content, shared }, versionOf) {
  const [main, , kind] = findFramework(content) ?? [];
  if (!main) return null;
  const scripts = Object.fromEntries(Object.entries(isObject(content.scripts) ? content.scripts : {})
    .filter(([, command]) => typeof command === 'string'));
  const own = new Map([...listed(content, ['peerDependencies']), ...listed(content)]);
  const hasViteConfig = names.some((name) => /^vite\.config\.[cm]?[jt]s$/.test(name));
  const hasVite = own.has('vite') || (shared.has('vite') && hasViteConfig);
  const isViteBuild = hasVite && (startsVite(scripts) || !OTHER_BUILDS.some((name) => own.has(name)));

  const rangeOf = (name) => {
    if (own.has(name)) return own.get(name);
    // In a monorepo the root often lists the tools for all packages.
    const isTool = name === 'typescript' || (name === 'vite' && hasVite) || [...TOPICS.tests, ...TOPICS.linter].includes(name);
    return isTool ? shared.get(name) : undefined;
  };
  const known = (list) => list.filter((name) => rangeOf(name) !== undefined);
  const topics = Object.fromEntries(Object.entries(TOPICS).map(([topic, list]) => [topic, known(list)]));
  const frameworks = known([...PLATFORMS, ...LIBRARIES].map(([name]) => name)).filter((name) => name !== main);
  const packages = [main, ...frameworks, ...known(BASICS), ...Object.values(topics).flat()];
  return {
    folder: rel || '.',
    framework: main === 'react' && kind === 'react-other' && isViteBuild ? REACT_VITE : kind,
    versions: Object.fromEntries(packages.map((name) =>
      [name, { value: rangeOf(name) ?? null, resolved: versionOf(folder, name) }])),
    ...topics,
    scripts,
  };
}

/** Tells whether the package.json of an installed package belongs to the project or to a workspace that it is part of. */
function packageGuard(root) {
  const isBelow = (folder, file) => {
    const rel = toRel(folder, file);
    return !path.isAbsolute(rel) && !/^\.\.(?:\/|$)/.test(rel);
  };
  const base = realPath(root);
  return (place) => {
    const real = realPath(path.join(place, 'package.json'));
    // pnpm links to a store in the node_modules at the root of the workspace.
    const [owner] = real.split(`${path.sep}node_modules${path.sep}`);
    return isBelow(base, real) || (owner !== real && isBelow(owner || path.parse(real).root, base));
  };
}

/**
 * Finds the installed version of a package as Node does: in node_modules of the folder and of every folder above it.
 * The first copy decides, also when its version is not known because it is damaged or outside of the project.
 * It remembers what it found in each folder, because many clients share the folders above them.
 */
function versionFinder(root) {
  const mayRead = packageGuard(root);
  const seen = new Map();
  /** The version of a copy in this folder, null when it is not known, and undefined without a copy. */
  const versionIn = (folder, name) => {
    const place = path.join(folder, 'node_modules', name);
    if (!fs.existsSync(path.join(place, 'package.json'))) return undefined;
    // Finding the real path is slow, so do it only where there is something.
    return mayRead(place) ? packageVersion(place) : null;
  };
  return function versionOf(folder, name) {
    if (!seen.has(folder)) seen.set(folder, { hasPackages: fs.existsSync(path.join(folder, 'node_modules')), versions: new Map() });
    const { hasPackages, versions } = seen.get(folder);
    if (!versions.has(name)) {
      const parent = path.dirname(folder);
      const own = hasPackages ? versionIn(folder, name) : undefined;
      const isEnd = own !== undefined || parent === folder;
      versions.set(name, isEnd ? own ?? null : versionOf(parent, name));
    }
    return versions.get(name);
  };
}

/** Whether the folders below hold packages of their own, which can be clients. pnpm also keeps mere settings in its file. */
function isWorkspace(folder, content, entries) {
  if (content.workspaces) return true;
  if (!entries.some((entry) => entry.name === PNPM && entry.isFile())) return false;
  try {
    return /^\uFEFF?(["']?)packages\1\s*:/m.test(fs.readFileSync(path.join(folder, PNPM), 'utf8'));
  } catch {
    return false;
  }
}

function readFolder(folder) {
  try {
    return fs.readdirSync(folder, { withFileTypes: true });
  } catch {
    return [];
  }
}

const byName = (a, b) => (a.name < b.name ? -1 : 1);

/**
 * The stacks of a project, the nearest folders first. `unreadable` lists the package.json files that are damaged, and
 * `isPartial` says that not all folders were searched, because there are too many or it took too long. Links are not followed.
 */
function scanStacks(root, { maxFolders, maxMs } = BY_HAND) {
  const start = performance.now();
  const base = path.resolve(root);
  const versionOf = versionFinder(base);
  const [stacks, unreadable] = [[], []];
  const queue = [{ rel: '', depth: 0, shared: new Map() }];
  let isPartial = false;
  for (let i = 0; i < queue.length; i += 1) {
    if (i > 0 && performance.now() - start >= maxMs) return { stacks, unreadable, isPartial: true };
    const { rel, depth, shared } = queue[i];
    const folder = path.join(base, rel);
    const entries = readFolder(folder);
    const names = entries.map(({ name }) => name);
    let content = {};
    let stack = null;
    let sharedBelow = shared;
    if (entries.some((entry) => entry.name === 'package.json' && entry.isFile())) {
      const parsed = parsePackage(folder);
      if (!parsed) unreadable.push(rel ? `${rel}/package.json` : 'package.json');
      if (isObject(parsed)) content = parsed;
      stack = describeStack({ rel, folder, names, content, shared }, versionOf);
      if (stack) stacks.push(stack);
      sharedBelow = new Map([...shared, ...listed(content)]);
    }
    // The code of a client holds no other client, but the root and a workspace can be a client and have others below them.
    const isOwnRoot = isWorkspace(folder, content, entries);
    if (!isOwnRoot && ((stack && rel) || depth === MAX_DEPTH)) continue;
    const folders = entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !SKIPPED.has(entry.name.toLowerCase()));
    for (const { name } of folders.sort(byName)) {
      if (queue.length < maxFolders) queue.push({ rel: rel ? `${rel}/${name}` : name, depth: isOwnRoot ? 1 : depth + 1, shared: sharedBelow });
      else isPartial = true;
    }
  }
  return { stacks, unreadable, isPartial };
}

/**
 * The UI stacks of a project, one for each folder. `value` is the range in package.json and `resolved` the installed version, or
 * null. `versions` starts with the package of the framework. The topics are lists of package names. All texts come from the
 * files of the project: clean them before you show them.
 */
const detectStacks = (root) => scanStacks(root).stacks;

/** The name of the framework of a stack, for people. */
function titleOf({ framework, versions }) {
  if (framework === REACT_VITE) return 'React with Vite';
  const [main] = Object.keys(versions);
  if (main === 'react') return isPreact(versions.react.value) ? 'Preact' : 'React without Vite';
  return [...PLATFORMS, ...LIBRARIES].find(([name]) => name === main)[1];
}

/** The file to start with in the profile for a stack, or null, and a sentence when there is none that fits. */
function profileOf(stack) {
  if (stack.framework === REACT_VITE) return { file: PROFILE, note: null };
  const missing = `There is no profile for ${titleOf(stack)} yet.`;
  if (stack.framework === 'other') {
    return { file: null, note: `${missing} Go by the code of the project and the official documentation for its version` };
  }
  return { file: PROFILE, note: `${missing} Use only what the profile ${REACT_VITE} says about React` };
}

module.exports = { AT_START, BY_HAND, MAX_DEPTH, detectStacks, profileOf, scanStacks, titleOf };
