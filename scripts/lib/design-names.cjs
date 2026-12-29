'use strict';

const path = require('node:path');
const { cleanText } = require('./text.cjs');

// Names that come from outside, before they become a path in the project.

/** Longer paths do not fit below the folder of a revision on Windows, where 260 characters are the limit for a whole path. */
const MAX_PATH = 140;
/** What Windows does not allow in a name, and characters that hide or turn around a part of it. */
const FORBIDDEN = /[<>:"|?*\\\p{Cc}\p{Cf}\p{Cs}\u2028\u2029\ufffd]/u;
const RESERVED = /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[\d¹²³]) *(?:\.|$)/i;

/** A name from outside as a quotation, safe to print. */
const quoteName = (name, limit = 160) => `"${cleanText(name, limit).replaceAll('"', "'")}"`;

/** Why a path with "/" between its parts cannot be stored below a folder, or null. */
function explainName(name) {
  const shown = quoteName(name);
  const parts = name.split('/');
  if (path.posix.isAbsolute(name) || path.win32.isAbsolute(name) || /^[a-z]:/i.test(name)) return `${shown} is a whole path and leads out of the folder`;
  if (parts.includes('..') || name.split('\\').includes('..')) return `${shown} leads out of the folder`;
  if (parts.some((part) => part === '' || part === '.')) return `${shown} is no usable name`;
  const wrong = FORBIDDEN.exec(name)?.[0];
  if (wrong) {
    const what = /[<>:"|?*\\]/.test(wrong) ? `the character ${wrong}` : 'a character that nobody can see or read';
    return `${shown} has ${what} in its name, which does not work on every computer. Rename it`;
  }
  if (parts.some((part) => /[. ]$/.test(part))) return `${shown} has a name that ends with a dot or a space, which Windows does not allow. Rename it`;
  if (parts.some((part) => RESERVED.test(part))) return `${shown} has a name that Windows keeps for itself. Rename it`;
  if ([...name].length > MAX_PATH) return `${shown} has a path of more than ${MAX_PATH} characters. Shorten it`;
  return null;
}

// ---- Names that tools obey

// Programs that look through a whole project find a file by its name and then follow it, run it or take settings from it. The name
// of such a file gets ".txt" at its end, and a dot at its start gets "_" before it. What is in the file stays as it is.

const SCRIPT = /\.(?:[cm]?[jt]s|[jt]sx)$/;
/** Instructions for agents, and pages that generators of websites turn into code. */
const MARKDOWN = /\.(?:md|mdx|markdown)$/;
/** A check of types reads each of these in the whole project, and no browser opens one. */
const TYPED = /\.(?:[cm]?ts|tsx)$/;
/** Test runners, benchmarks and Storybook. */
const TEST_FOLDERS = ['test', 'tests', '__tests__', 'spec', 'specs', 'e2e', '__mocks__', 'cypress', 'playwright', 'benchmarks'];
const TEST_NAME = /^test\.|^(?:test|spec)-|[-_.](?:test|spec)\.|[._](?:cy|e2e|bench|benchmark|story|stories)\./;
/** Settings, and scripts that a tool runs because of their name. */
const SETTINGS = /\.(?:config|setup|workspace|11ty|11tydata|paths)\.|^setup-?(?:tests?|files?)\.|^_meta\.|^(?:grunt|gulp|jake|danger|knex)file\./;
/** Manifests of packages, workspaces, builds and agents. Many tools look for them in every folder, or in all folders above. */
const MANIFEST_NAMES = [
  'package', 'npm-shrinkwrap', 'deno', 'jsr', 'bower', 'composer', 'lerna', 'nx', 'project', 'rush', 'turbo', 'angular', 'biome', 'global',
  'renovate', 'vercel', 'wrangler', 'firebase', 'mcp', 'opencode', 'crush', '_category_',
];
const isManifest = (name) => name.endsWith('.json') && (MANIFEST_NAMES.includes(name.slice(0, -5))
  || /^[tj]sconfig|(?:^|[-.])lock\.json$|\.(?:config|stories|11tydata)\.json$/.test(name));
const TEXT_MANIFEST = /^(?:[\w-]*requirements(?:[-._]\w+)?|cmakelists)\.txt$/;

/** A name as file systems compare it, also those that know more than one form of a letter. */
const fold = (name) => name.normalize('NFKC').toUpperCase().toLowerCase();

/** Whether tools in a project read or run a file with this path by themselves. */
function isObeyed(rel) {
  const folders = fold(rel).split('/');
  const name = folders.pop();
  if ([...folders, name].some((part) => part.startsWith('.'))) return true;
  if (MARKDOWN.test(name) || TYPED.test(name) || isManifest(name) || TEXT_MANIFEST.test(name)) return true;
  return SCRIPT.test(name) && (TEST_NAME.test(name) || SETTINGS.test(name) || folders.some((part) => TEST_FOLDERS.includes(part)));
}

/** The path under which a file from outside is stored: its own, unless a tool would obey it. */
function storedName(rel) {
  const name = rel.split('/').map((part) => (fold(part).startsWith('.') ? `_${part}` : part)).join('/');
  return isObeyed(rel) ? `${name}.txt` : name;
}

const keyOf = (part) => part.normalize('NFC').toLowerCase();

/** Pairs of paths, or of their folders, that would be stored as one where case or the form of accents does not count. */
function findClashes(names) {
  const known = new Map();
  const clashes = new Map();
  for (const name of names) {
    const [parts, places] = [name.split('/'), storedName(name).split('/')];
    for (let end = 1; end <= parts.length; end += 1) {
      const part = parts.slice(0, end).join('/');
      const key = keyOf(places.slice(0, end).join('/'));
      if (!known.has(key)) known.set(key, part);
      else if (known.get(key) !== part && !clashes.has(key)) clashes.set(key, [known.get(key), part]);
    }
  }
  return [...clashes.values()];
}

/** What to say about such a pair. */
function explainClash([one, other]) {
  const why = keyOf(one) === keyOf(other)
    ? 'differ only in upper and lower case or in the form of an accent. On Windows and macOS one of them would be lost' : 'would get the same name here';
  return `${quoteName(one)} and ${quoteName(other)} ${why}. Rename one`;
}

module.exports = { explainClash, explainName, findClashes, quoteName, storedName };
