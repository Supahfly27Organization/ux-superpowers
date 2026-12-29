'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { realPath, toRel } = require('./paths.cjs');
const { DEPENDENCIES, installedVersion, parsePackage } = require('./web-tools.cjs');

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

/** Clients are often a few folders deep, as in src/Shop.Web/ClientApp. */
const MAX_DEPTH = 4;
/** An end for enormous repositories. The nearest folders come first, so clients are rarely behind it. */
const MAX_FOLDERS = 5000;
/** Results of builds, installed packages and samples for tests: a package.json in them is no client of the project. */
const SKIPPED = new Set(['node_modules', 'bin', 'obj', 'dist', 'build', 'out', 'target', 'vendor', 'coverage', 'fixtures', '__fixtures__']);

const PROFILE = path.join(__dirname, '..', '..', 'profiles', REACT_VITE, 'README.md').split(path.sep).join('/');

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** What a package.json lists, as {name: range}, for these fields. A range that is no text is null. */
function listed(content, fields = DEPENDENCIES) {
  const entries = fields.flatMap((field) => (isObject(content[field]) ? Object.entries(content[field]) : []));
  return new Map(entries.reverse().map(([name, range]) => [name, typeof range === 'string' ? range : null]));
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

/** The stack of one folder, or null. `above` are the contents of the package.json files above it, the nearest first. */
function describeStack({ rel, folder, names, content, above }, mayRead) {
  const [main, , kind] = findFramework(content) ?? [];
  if (!main) return null;
  const scripts = Object.fromEntries(Object.entries(isObject(content.scripts) ? content.scripts : {})
    .filter(([, command]) => typeof command === 'string'));
  const own = new Map([...listed(content, ['peerDependencies']), ...listed(content)]);
  // In a monorepo the root often lists the tools for all packages.
  const shared = new Map([...above].reverse().flatMap((one) => [...listed(one)]));
  const hasViteConfig = names.some((name) => /^vite\.config\.[cm]?[jt]s$/.test(name));
  const hasVite = own.has('vite') || (shared.has('vite') && hasViteConfig);
  const isViteBuild = hasVite && (startsVite(scripts) || !OTHER_BUILDS.some((name) => own.has(name)));

  const rangeOf = (name) => {
    if (own.has(name)) return own.get(name);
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
      [name, { value: rangeOf(name) ?? null, resolved: installedVersion(folder, name, mayRead) }])),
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
 * `isPartial` says that the project has more folders than were searched. Links are not followed.
 */
function scanStacks(root, { maxFolders = MAX_FOLDERS } = {}) {
  const base = path.resolve(root);
  const mayRead = packageGuard(base);
  const [stacks, unreadable] = [[], []];
  const queue = [{ rel: '', depth: 0, above: [] }];
  let isPartial = false;
  for (let i = 0; i < queue.length; i += 1) {
    const { rel, depth, above } = queue[i];
    const folder = path.join(base, rel);
    const entries = readFolder(folder);
    let packages = above;
    let stack = null;
    if (entries.some((entry) => entry.name === 'package.json' && entry.isFile())) {
      const parsed = parsePackage(folder);
      if (!parsed) unreadable.push(rel ? `${rel}/package.json` : 'package.json');
      const content = isObject(parsed) ? parsed : {};
      stack = describeStack({ rel, folder, names: entries.map(({ name }) => name), content, above }, mayRead);
      if (stack) stacks.push(stack);
      packages = [content, ...above];
    }
    // The code of a client holds no other client, but a root can be both a client and a workspace.
    if (depth === MAX_DEPTH || (stack && rel)) continue;
    const folders = entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !SKIPPED.has(entry.name.toLowerCase()));
    for (const { name } of folders.sort(byName)) {
      if (queue.length < maxFolders) queue.push({ rel: rel ? `${rel}/${name}` : name, depth: depth + 1, above: packages });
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

module.exports = { MAX_DEPTH, detectStacks, profileOf, scanStacks, titleOf };
