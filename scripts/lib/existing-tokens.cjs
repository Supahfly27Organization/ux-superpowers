'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { declarationsOf } = require('./css.cjs');
const { isBinary } = require('./hash.cjs');
const { valueText } = require('./token-values.cjs');

/** Folders with installed or built files. Folders that start with a dot are left out too. */
const SKIPPED = new Set(['node_modules', 'bower_components', 'vendor', 'dist', 'build', 'out', 'target', 'coverage', 'storybook-static']);
/** The documents of this plugin, whose prototypes have variables of their own. */
const OWN = 'docs/ux-superpowers';
const STYLES = /\.(?:css|pcss|postcss|scss|less|vue|svelte|astro|html?)$/i;
const MINIFIED = /\.min\.[a-z]+$/i;
/** tokens.json, design-tokens.json, brand.tokens.json, and every JSON file in a folder with the name tokens. */
const TOKEN_FILE = /(?:^|\/)(?:(?:[^/]*[-_.])?tokens?\.json|(?:design-)?tokens\/(?:.*\/)?[^/]+\.json)$/i;
/** What tools write at the start of a file that they make. */
const GENERATED = /@generated|do not edit|auto-?generated|tailwindcss v\d/i;
/** Nobody writes a longer file by hand. */
const MAX_BYTES = 1024 * 1024;

/** The files below the root that a person may have written tokens in, in the order of their names. Links are not followed. */
function* sourceFiles(root) {
  const open = [''];
  while (open.length) {
    const folder = open.pop();
    let entries;
    try {
      entries = fs.readdirSync(path.join(root, folder), { withFileTypes: true });
    } catch {
      continue; // It is gone, or not ours to read.
    }
    const folders = [];
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const rel = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.isFile()) {
        if ((STYLES.test(rel) && !MINIFIED.test(rel)) || TOKEN_FILE.test(rel)) yield rel;
      } else if (entry.isDirectory() && !entry.name.startsWith('.') && !SKIPPED.has(entry.name.toLowerCase()) && rel !== OWN) {
        folders.push(rel);
      }
    }
    open.push(...folders.reverse());
  }
}

/** The text of a file that a person wrote, or null. */
function readSource(root, rel) {
  try {
    const file = path.join(root, rel);
    if (fs.statSync(file).size > MAX_BYTES) return null;
    const buf = fs.readFileSync(file);
    const text = isBinary(buf) ? '' : buf.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
    return text && !GENERATED.test(text.slice(0, 500)) ? text : null;
  } catch {
    return null;
  }
}

/** Where a variable holds, when that is not the whole page. Layers and the names of the root element say nothing about it. */
function whereOf(inside) {
  const places = inside.filter((place) => place && !/^@layer\b/i.test(place) && !/^(?::root|:host|html|,|\s)+$/i.test(place));
  return places.length ? places.join(' ') : null;
}

function variablesIn(rel, text) {
  return [...declarationsOf(rel, text)].filter(({ name }) => name.startsWith('--'))
    .map(({ name, value, line, inside }) => ({ name, value, line, where: whereOf(inside) }));
}

const JSON_PARTS = /("(?:[^"\\]|\\.)*")(\s*:)?|[{}[\]]|[^\s,:{}[\]"]+/g;

/**
 * The tokens of a JSON file by their path, such as "color.ink". A token is an object with `$value`, or `value` in older files.
 * This looks at the text and not at the parsed data, because only the text has lines and keeps the order.
 */
function tokensInJson(text) {
  JSON.parse(text); // Throws when the file is broken, so that the loop below can rely on it.
  const found = [];
  const open = []; // The key at each level around the current place.
  let value = null; // The value that is being read: {start, depth, line, name}.
  let [line, from] = [1, 0];
  for (const { 0: part, 1: string, 2: colon, index } of text.matchAll(JSON_PARTS)) {
    const end = index + part.length;
    if ('{['.includes(part)) {
      // In { "value": { "$value": 1 } }, "value" is the name of a token.
      if (value?.start === null && part === '{' && !value.isNew) value = null;
      if (value?.start === null) value.start = index;
      open.push(null);
    } else if (']}'.includes(part)) {
      open.pop();
    } else if (colon) {
      const key = JSON.parse(string);
      open[open.length - 1] = key;
      if (!value && ['$value', 'value'].includes(key) && open.length > 1) {
        line += text.slice(from, index).split('\n').length - 1;
        from = index;
        value = { start: null, depth: open.length, line, name: open.slice(0, -1).filter((name) => name !== null).join('.'), isNew: key === '$value' };
      }
      continue;
    } else if (value?.start === null) {
      value.start = index;
    }
    if (value && value.start !== null && open.length === value.depth) {
      found.push({ name: value.name, value: valueText(JSON.parse(text.slice(value.start, end))), line: value.line, where: null });
      value = null;
    }
  }
  return found;
}

/**
 * The design tokens that the code of a project has, as [{name, value, file, line, where}]: variables in CSS, those in `@theme` of Tailwind,
 * and JSON token files. A name with several values, as for a dark theme, is there several times, and `where` says where each holds:
 * the media query or selector, or null for the whole page. Reads only. Installed, built and generated files are left out.
 */
function readExistingTokens(root) {
  const tokens = [];
  for (const file of sourceFiles(root)) {
    const text = readSource(root, file);
    if (text === null) continue;
    try {
      const found = TOKEN_FILE.test(file) ? tokensInJson(text) : variablesIn(file, text);
      for (const { name, value, line, where } of found) tokens.push({ name, value, file, line, where });
    } catch {
      // A JSON file that is broken holds no tokens that anybody could use.
    }
  }
  return tokens;
}

/** Whether `isWanted` is true for the text of a style file of the code. `except` lists files that do not count, such as prototypes. */
function isInStyles(root, isWanted, except = []) {
  for (const file of sourceFiles(root)) {
    if (TOKEN_FILE.test(file) || except.includes(file)) continue;
    if (isWanted(readSource(root, file) ?? '')) return true;
  }
  return false;
}

module.exports = { isInStyles, readExistingTokens };
