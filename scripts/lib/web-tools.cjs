'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { quotedPath, toRel } = require('./paths.cjs');

// Which tools for checks in a browser a project has. This reads package.json files and starts nothing.

/** `names` are the packages that provide the tool; the first one is suggested. `lowest` is [major, minor]. */
const TOOLS = {
  // Reports of Playwright name the projects that were run since 1.64.
  playwright: { names: ['@playwright/test', 'playwright'], lowest: [1, 64], needsBrowser: true },
  axe: { names: ['@axe-core/playwright', 'axe-core'], lowest: [0, 0], needsBrowser: false },
};
const MANAGERS = {
  npm: { add: 'npm install --save-dev', install: 'npm install', run: 'npx', lockfiles: ['package-lock.json'] },
  pnpm: { add: 'pnpm add --save-dev', install: 'pnpm install', run: 'pnpm exec', lockfiles: ['pnpm-lock.yaml'] },
  yarn: { add: 'yarn add --dev', install: 'yarn install', run: 'yarn', lockfiles: ['yarn.lock'] },
  bun: { add: 'bun add --dev', install: 'bun install', run: 'bunx', lockfiles: ['bun.lock', 'bun.lockb'] },
};
const DEPENDENCIES = ['dependencies', 'devDependencies', 'optionalDependencies'];
/** How far below the root a package of a monorepo may be, such as apps/web. */
const MAX_DEPTH = 2;

/** The content of a package.json, or null when it is missing or damaged. */
function parsePackage(folder) {
  try {
    return JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8').replace(/^\uFEFF/, '')) ?? {};
  } catch {
    return null;
  }
}

/** The same, but empty when it is missing or damaged. */
const readPackage = (folder) => parsePackage(folder) ?? {};

function subfolders(folder) {
  try {
    return fs.readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules')
      .map((entry) => path.join(folder, entry.name));
  } catch {
    return [];
  }
}

/** The root and the folders near it that have a package.json. */
function packageFolders(root) {
  const levels = [[root]];
  for (let depth = 0; depth < MAX_DEPTH; depth += 1) levels.push(levels.at(-1).flatMap(subfolders));
  return levels.flat().filter((folder) => fs.existsSync(path.join(folder, 'package.json')));
}

/**
 * The installed version, looked up as Node does: in node_modules of the folder and of every folder above it.
 * `mayRead` can refuse the folder of a package, for example because it is a link to somewhere else.
 */
function installedVersion(folder, name, mayRead = () => true) {
  for (let at = folder; ; at = path.dirname(at)) {
    const place = path.join(at, 'node_modules', name);
    const { version } = mayRead(place) ? readPackage(place) : {};
    if (/^\d+\.\d+\./.test(version)) return String(version);
    if (path.dirname(at) === at) return null;
  }
}

function findManager(root) {
  const [, named] = /^(npm|pnpm|yarn|bun)@/.exec(readPackage(root).packageManager) ?? [];
  const hasLockfile = ({ lockfiles }) => lockfiles.some((file) => fs.existsSync(path.join(root, file)));
  return MANAGERS[named] ?? Object.values(MANAGERS).find(hasLockfile) ?? MANAGERS.npm;
}

function isTooOld(version, [major, minor]) {
  const [ownMajor, ownMinor] = version.split('.').map(Number);
  return ownMajor < major || (ownMajor === major && ownMinor < minor);
}

/** One tool as the project has it: the best of the packages that list it, because others only bring it along. */
function findTool(root, folders, { names, lowest, needsBrowser }) {
  const manager = findManager(root);
  const commandFor = (folder, first) => [
    ...(folder === root ? [] : [`cd ${quotedPath(toRel(root, folder))}`]), first,
    ...(needsBrowser ? [`${manager.run} playwright install chromium`] : []),
  ].join(' && ');

  let best = { status: 'tool-missing', version: null, install: commandFor(root, `${manager.add} ${names[0]}`) };
  for (const folder of folders) {
    const content = readPackage(folder);
    const isListed = (name) => DEPENDENCIES.some((field) => Object.hasOwn(content[field] ?? {}, name));
    for (const name of names.filter(isListed)) {
      const version = installedVersion(folder, name);
      if (version && !isTooOld(version, lowest)) return { status: 'available', version, install: '' };
      if (version) best = { status: 'version-too-old', version, install: commandFor(folder, `${manager.add} ${name}@latest`) };
      else if (!best.version) best = { ...best, install: commandFor(folder, manager.install) };
    }
  }
  return best;
}

/**
 * The tools for checks in a browser. `install` is the command that a person has to approve; it is empty
 * when nothing has to be installed. A tool counts as available only when a package.json of the project
 * lists it and it is in node_modules.
 */
function findWebTools(root) {
  const base = path.resolve(root);
  const folders = packageFolders(base);
  return { playwright: findTool(base, folders, TOOLS.playwright), axe: findTool(base, folders, TOOLS.axe) };
}

const LOWEST_PLAYWRIGHT = TOOLS.playwright.lowest.join('.');
const isPlaywrightTooOld = (version) => isTooOld(version, TOOLS.playwright.lowest);

module.exports = { DEPENDENCIES, LOWEST_PLAYWRIGHT, findWebTools, installedVersion, isPlaywrightTooOld, parsePackage };
