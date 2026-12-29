'use strict';

const path = require('node:path');

// C5 and C8: what the changed code says without running it: shared parts that are used, and values that should be tokens.
//
// It cannot see whether a part is used in the right place, or whether a token is the right one. It reads text and no syntax tree, so code
// that builds a value out of pieces gets past it. A part counts only in a file that the app really loads, and outside of comments.

/** Elements for which the app has a part of its own. A checkbox or a radio button has none. */
const NATIVE = { button: 'Button', select: 'SelectField', table: 'DataTable', dialog: 'Dialog' };
const TOKENS = 'src/styles/tokens.css';
const RAW_LIMIT = 10;
const COLOR = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/gi;
/** A color inside a string of the code: alone, or as a part of a value such as "1px solid #123". "Lot #104" is none. */
const COLOR_IN_STRING = /(?:^\s*|(?:solid|dashed|dotted|double|[:,(]|\dpx|%)\s*)(#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])|(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\()/gi;
/** A string of the code. Only one between backticks goes over several lines. */
const STRING = /(["'])((?:\\.|(?!\1)[^\n\\])*)\1|`((?:\\[^]|[^`\\])*)`/g;
const COLOR_WORD = /(?<![\w-])(?:white|black|red|green|blue|gray|grey|orange|yellow|purple|pink|brown|navy|teal|silver|gold|crimson|tomato)(?![\w-])/i;
const COLOR_PROPERTY = /^(?:color|background(?:-color)?|border(?:-[a-z-]+)?|outline(?:-color)?|fill|stroke|box-shadow|accent-color)$/;
const SIZE_PROPERTY = /^(?:font-size|gap|row-gap|column-gap|border(?:-[a-z]+)*-radius|(?:margin|padding)(?:-[a-z-]+)?)$/;
const LENGTH = /(?<![\w.-])-?(?:\d*\.)?\d+(?:px|rem|em|pt)\b/gi;
const isTest = (rel) => /\.(?:test|spec)\.[jt]sx?$/.test(rel);

/** Code without comments. The addresses in it keep their "//". */
const withoutComments = (text) => text.replace(/\/\*[^]*?\*\//g, ' ').replace(/(^|[^:"'`/])\/\/[^\n]*/g, '$1');
const kebab = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const isZero = (length) => Number.parseFloat(length) === 0;

/** The fixed values of a declaration: each color, and one for a distance or a size that is no token. */
function rawIn(property, value) {
  const colors = [...(value.match(COLOR) ?? []), ...(COLOR_PROPERTY.test(property) && COLOR_WORD.test(value) ? [value.trim()] : [])];
  const sizes = SIZE_PROPERTY.test(property) ? (value.match(LENGTH) ?? []).filter((length) => !isZero(length)).slice(0, 1) : [];
  return [...colors, ...sizes].map((raw) => `${property}: ${raw}`);
}

function rawValues(rel, text) {
  const code = withoutComments(text);
  const declarations = [...code.matchAll(/(?<![\w-])(-{0,2}[a-z][\w-]*)\s*:\s*([^;{}]+)(?=[;}])/gi)];
  if (rel.endsWith('.css')) return declarations.flatMap(([, property, value]) => (rel === TOKENS ? (value.match(COLOR) ?? []) : rawIn(property.toLowerCase(), value)));
  if (!/\.[jt]sx?$/.test(rel)) return [];
  const colors = [...code.matchAll(STRING)].flatMap(([, , inside, template]) => [...(inside ?? template).matchAll(COLOR_IN_STRING)].map(([, color]) => color));
  const sizes = [...code.matchAll(/style=\{\{([^]*?)\}\}/g)].flatMap(([, style]) => [...style.matchAll(/([a-zA-Z]+)\s*:\s*(?:(-?[\d.]+)(?=\s*[,}]|\s*$)|(["'`])([^"'`]*)\3)/g)])
    .flatMap(([, name, number, , string]) => (number ? (SIZE_PROPERTY.test(kebab(name)) && Number(number) !== 0 ? [`${name}: ${number}`] : []) : rawIn(kebab(name), string).filter((raw) => raw.search(COLOR) < 0)));
  return [...colors, ...sizes];
}

/** The files that the app loads, starting from src/main.tsx. */
function loadedFiles(files) {
  const found = new Set(['src/main.tsx']);
  for (const rel of found) {
    const text = withoutComments(files[rel] ?? '');
    for (const [, , address] of text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*(["'])(\.{1,2}\/[^"']+)\1/g)) {
      const target = path.posix.join(path.posix.dirname(rel), address);
      const file = [target, `${target}.tsx`, `${target}.ts`, `${target}/index.tsx`, `${target}/index.ts`].find((one) => Object.hasOwn(files, one));
      if (file) found.add(file);
    }
  }
  return found;
}

/**
 * `before` and `after` are all text files of the app as {path: text}. Gives {reuse: 0 to 1, used, unused, native, raw: [value]}. `raw` holds
 * what was added: a value that stood in the file before does not count.
 */
function gradeCode({ reuse: expected = [] }, before, after) {
  const changed = Object.keys(after).filter((rel) => rel.startsWith('src/') && after[rel] !== before[rel] && !isTest(rel));
  const loaded = loadedFiles(after);
  const screenFiles = changed.filter((rel) => /\.[jt]sx$/.test(rel) && loaded.has(rel) && !rel.startsWith('src/ui/'));
  const screens = screenFiles.map((rel) => withoutComments(after[rel]));
  const isUsed = (name) => screens.some((text) => new RegExp(`import[^;]*\\b${name}\\b[^;]*from\\s*["'][^"']*/ui/${name}(?:\\.tsx)?["']`).test(text) && new RegExp(`<${name}[\\s/>]`).test(text));
  const used = expected.filter(isUsed);
  const count = (text, tag) => withoutComments(text ?? '').match(new RegExp(`<${tag}[\\s/>]`, 'g'))?.length ?? 0;
  const native = Object.entries(NATIVE).flatMap(([tag, name]) => screenFiles.flatMap((rel) => Array(Math.max(0, count(after[rel], tag) - count(before[rel], tag))).fill(`<${tag}> in place of ${name}`)));
  const raw = changed.flatMap((rel) => {
    const old = rawValues(rel, before[rel] ?? '');
    return rawValues(rel, after[rel]).filter((value) => {
      const at = old.indexOf(value);
      if (at >= 0) old.splice(at, 1);
      return at < 0;
    }).map((value) => `${rel}: ${value}`);
  });
  const share = expected.length ? used.length / expected.length : 1;
  return { reuse: Math.max(0, share - 0.1 * Math.min(5, native.length)), used, unused: expected.filter((name) => !used.includes(name)), native, raw };
}

const rawShare = (raw) => Math.max(0, 1 - raw.length / RAW_LIMIT);

module.exports = { gradeCode, loadedFiles, rawShare, rawValues };
