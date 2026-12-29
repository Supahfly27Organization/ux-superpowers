'use strict';

// Reads what a style says about type and corners: text size, typeface, weight, line height and corner radius.

const MAX_VALUE = 500;

/** The value with its variables filled in, or null when one is missing, leads to itself or makes the value too long. */
function fillIn(value, variables) {
  let text = value;
  for (let i = 0; i < 10 && /var\(/i.test(text); i += 1) {
    text = text.replace(/var\(\s*(--[^\s,()]+)\s*(?:,([^()]*))?\)/gi, (whole, name, fallback) => variables.get(name) ?? fallback ?? 'none(');
    if (text.length > MAX_VALUE || text.includes('none(')) return null;
  }
  return text.length > MAX_VALUE || /var\(/i.test(text) ? null : text.trim();
}

const PARTS = /(?:"[^"]*"|'[^']*'|\((?:[^()]|\([^()]*\))*\)|[^\s"'()])+/g;
const BEFORE_SIZE = /^(?:normal|italic|oblique|small-caps|bold|bolder|lighter|\d+|(?:ultra-|extra-|semi-)?(?:condensed|expanded))$/i;

/** The parts of a `font` as {weight, size, height, families}, or {} for one like "inherit". */
function readFont(value) {
  const text = value.replace(/\s*\/\s*/g, '/');
  const before = [];
  for (const { 0: part, index } of text.matchAll(PARTS)) {
    if (BEFORE_SIZE.test(part)) before.push(part);
    else {
      const families = text.slice(index + part.length).trim();
      const [size, height] = part.split('/');
      return families ? { weight: before.find((one) => /^(?:bold|\d+)$/i.test(one)), size, height, families } : {};
    }
  }
  return {};
}

const REM = 16;
const PIXELS = { px: 1, pt: 4 / 3 };
const NUMBER = /^(\d+(?:\.\d+)?|\.\d+)([a-z]+|%)?$/i;
const round = (number) => Math.round(number * 100) / 100;

/** A length as text that is equal for equal ones, or null for another text. Without `rem`, nobody knows how long 1rem is. */
function lengthKey(text, rem) {
  const [, number, unit] = NUMBER.exec(text) ?? [];
  if (unit?.toLowerCase() === 'rem') return rem ? `${round(number * rem)}px` : `${Number(number)}rem`;
  return Object.hasOwn(PIXELS, unit?.toLowerCase() ?? '') ? `${round(number * PIXELS[unit.toLowerCase()])}px` : null;
}

/** A size as text that is equal for equal sizes, or null for one that depends on the text around it. */
function readSize(text, rem = REM) {
  const key = lengthKey(text, rem);
  if (key) return key;
  return /^(?:clamp|min|max|calc)\(/i.test(text) || /^[\d.]+v(?:w|h|min|max|i|b)$/i.test(text) ? text : null;
}

const firstFamily = (families) => /^\s*(?:"([^"]*)"|'([^']*)'|([^,]*))/.exec(families).slice(1).find((name) => name !== undefined).trim();

// ---- One value

/** A value that takes a name: a variable, a function of a theme, or something that code fills in. */
const USES_NAME = /\b(?:var|theme|token|get|env)\(|[$@]|#\{|--[\w-]*\(/i;
const KEEPS = /^(?:inherit|initial|unset|revert|revert-layer|normal|auto|none)$/i;
const SIZE_WORD = /^(?:xx?-small|small|medium|large|xx?x?-large|smaller|larger)$/i;
/** The device chooses the typeface. */
const GENERIC = /^(?:serif|sans-serif|monospace|cursive|fantasy|math|emoji|fangsong|system-ui|ui-[\w-]+|-apple-system|blinkmacsystemfont)$/i;
const ICON_FONT = /icon|awesome|glyph|symbol|emoji|fontello|codicon/i;
const CODE_FONT = /\bmono(?:space)?\b|\b(?:menlo|consolas|courier|monaco)\b|\bcode\b/i;
/** Up to here a corner only takes the edge off. */
const HAIRLINE = 2;
/** From here on a corner makes the side round, however large it is. */
const ROUND = 99;

const isCodeFont = (families) => CODE_FONT.test(families);

function sizeOf(text, rem) {
  if (USES_NAME.test(text) || KEEPS.test(text)) return [];
  const [, number, unit = ''] = NUMBER.exec(text) ?? [];
  // Nobody reads a text of one pixel. It hides something.
  if (number && (Number(number) === 0 || (unit === 'px' && Number(number) <= 1))) return [];
  if (['em', '%'].includes(unit)) return Number(number) === (unit === 'em' ? 1 : 100) ? [] : [{ key: text, isRough: true }];
  if (SIZE_WORD.test(text)) return [{ key: text.toLowerCase(), isRough: true }];
  const key = readSize(text, rem);
  return key ? [{ key: key.replace(/\s+/g, ''), isRough: !lengthKey(text, rem) || unit === 'pt' }] : [];
}

function familyOf(text) {
  const name = firstFamily(text);
  if (!/^[\w.-][\w\s.&+-]*$/.test(name) || KEEPS.test(name) || /^\d/.test(name) || ICON_FONT.test(name)) return [];
  // The same typeface as one file for all weights.
  const key = name.toLowerCase().replace(/\s+(?:variable|vf|fallback)$/, '');
  return [{ kind: isCodeFont(text) ? 'code' : 'family', key, text: name, isRough: GENERIC.test(name) }];
}

function weightOf(text) {
  const key = /^bold$/i.test(text) ? '700' : text;
  return /^\d{1,4}$/.test(key) && key !== '400' ? [{ key }] : [];
}

function heightOf(text, rem) {
  const [, number, unit = ''] = NUMBER.exec(text) ?? [];
  if (!number || [0, 1].includes(Number(number))) return [];
  if (['', 'em', '%'].includes(unit)) return [{ key: String(round(unit === '%' ? number / 100 : Number(number))) }];
  const key = lengthKey(text, rem);
  return key ? [{ key }] : [];
}

/** Each length of a corner. A percentage follows the size of the box, as in a circle. */
function cornersOf(text, rem) {
  const plain = text.replace(/[\w-]*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, ' ').replaceAll('/', ' ');
  return plain.split(/\s+/).flatMap((one) => {
    const key = lengthKey(one, rem);
    if (!key || (key.endsWith('px') && Number.parseFloat(key) <= HAIRLINE)) return [];
    return [{ key: Number.parseFloat(key) >= ROUND ? 'round' : key, text: one }];
  });
}

const READERS = { size: sizeOf, family: familyOf, weight: weightOf, height: heightOf, corner: cornersOf };
const PROPERTIES = { 'font-size': 'size', 'font-family': 'family', 'font-weight': 'weight', 'line-height': 'height' };
/** The kind of a CSS property that has only one: "size", "family", "weight", "height" or "corner". */
const kindOfProperty = (name) => PROPERTIES[name] ?? (/^(?:-webkit-|-moz-)?border-[a-z-]*radius$/.test(name) ? 'corner' : null);

/** The parts of a value that is a whole `font`, such as "600 27px/1.2 Lora", as [[kind, text]]. Empty for any other. */
function shorthandParts(value) {
  const { weight, size = '', height, families } = readFont(value.trim());
  if (!/^(?:\d|\.\d)[\d.]*(?:px|rem|em|pt|%)$|^(?:clamp|calc|min|max)\(/i.test(size) || !/^["'a-z-]/i.test(families)) return [];
  return Object.entries({ size, family: families, weight, height }).filter(([, one]) => one);
}

/** What a value of this kind sets, as [{kind, key, text, isRough}]. */
function readKind(kind, value, rem = REM) {
  const text = value.replace(/\s*!\w+\s*$/, '').trim();
  return text && text.length <= MAX_VALUE ? READERS[kind](text, rem).map((one) => ({ kind, text, isRough: false, ...one })) : [];
}

/** The parts of a declaration as [[kind, value]]. */
function partsOf(name, value) {
  const kind = kindOfProperty(name);
  if (kind) return [[kind, value]];
  if (name !== 'font') return [];
  const { weight, size = '', height, families } = readFont(value.replace(/\s*!important\s*$/i, ''));
  if (!/^[\d.]|\(|[$@]/.test(size) && !SIZE_WORD.test(size)) return []; // No such value of `font`, but perhaps the name of a typeface.
  return Object.entries({ size, family: families, weight, height }).filter(([, one]) => one);
}

/**
 * What a declaration says about type and corners, as [{kind, key, text, isRough}]. The `key` is equal for equal values. `kind` is "size",
 * "family", "code" for a typeface with letters of one width, "weight", "height" or "corner". `isRough` marks a value that depends on the text
 * around it, on the window or on the device. Nothing for a value that takes a name, that keeps what is there, and for an icon font.
 */
const readType = (name, value, rem) => partsOf(name, value.length > MAX_VALUE ? '' : value).flatMap(([kind, one]) => readKind(kind, one, rem));

module.exports = { ICON_FONT, REM, USES_NAME, fillIn, firstFamily, isCodeFont, partsOf, readFont, readKind, readSize, readType, shorthandParts };
