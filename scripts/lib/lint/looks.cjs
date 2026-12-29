'use strict';

const { findColors, isSameColor } = require('../color.cjs');
const { declarationsOf, isToolBar } = require('../css.cjs');
const { isInStyles } = require('../existing-tokens.cjs');
const { DESIGNED } = require('../gates.cjs');
const { cleanText } = require('../text.cjs');

const MAX_SIZES = 6;
/** The typefaces that a page gets when nobody chooses one, by their names in lower case. */
const DEFAULT_FONTS = new Set(['inter', 'roboto', 'arial', 'helvetica', 'helvetica neue', 'open sans', 'lato', 'montserrat', 'poppins', 'dm sans',
  'space grotesk', 'plus jakarta sans', 'playfair display', 'times', 'times new roman', 'segoe ui', 'system-ui', 'ui-sans-serif', '-apple-system',
  'blinkmacsystemfont', 'sans-serif', 'serif']);
/** For these, "the typeface of the device" is a reason too. */
const SYSTEM_FONTS = new Set(['system-ui', 'ui-sans-serif', '-apple-system', 'blinkmacsystemfont']);
/** The action colors that kits come with, in their older and newer values. */
const KIT_COLORS = Object.entries({
  Tailwind: ['#3b82f6', '#2563eb', '#6366f1', '#4f46e5', '#8b5cf6', '#7c3aed', '#a855f7', '#9333ea', 'oklch(0.623 0.214 259.815)', 'oklch(0.546 0.245 262.881)',
    'oklch(0.585 0.233 277.117)', 'oklch(0.511 0.262 276.966)', 'oklch(0.606 0.25 292.717)', 'oklch(0.541 0.281 293.009)', 'oklch(0.627 0.265 303.9)',
    'oklch(0.558 0.288 302.321)'],
  Bootstrap: ['#0d6efd', '#007bff'],
  'Material UI': ['#1976d2'],
}).flatMap(([kit, colors]) => colors.map((color) => ({ kit, color })));

// ---- Reading the CSS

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

/** The size and the typefaces of a `font`, or {} for one like "inherit". */
function readFont(value) {
  const text = value.replace(/\s*\/\s*/g, '/');
  const part = [...text.matchAll(PARTS)].find(([one]) => !BEFORE_SIZE.test(one));
  const families = part && text.slice(part.index + part[0].length).trim();
  return families ? { size: part[0].split('/')[0], families } : {};
}

const PIXELS = { px: 1, rem: 16, pt: 4 / 3 };
/** A size as text that is equal for equal sizes, or null for one that depends on the text around it. */
function readSize(text) {
  const [, number, unit] = /^(\d+(?:\.\d+)?|\.\d+)(px|rem|pt)$/i.exec(text) ?? [];
  if (number) return `${Math.round(Number(number) * PIXELS[unit.toLowerCase()] * 100) / 100}px`;
  return /^(?:clamp|min|max|calc)\(/i.test(text) || /^[\d.]+v(?:w|h|min|max|i|b)$/i.test(text) ? text : null;
}

const firstFamily = (families) => /^\s*(?:"([^"]*)"|'([^']*)'|([^,]*))/.exec(families).slice(1).find((name) => name !== undefined).trim();

/** The text sizes and first typefaces of a prototype, and the kit colors in it, each with its place. */
function readLook({ data }, readText) {
  const declarations = [...new Set(data.files ?? [])].flatMap((file) =>
    [...declarationsOf(file, readText(file) ?? '')].filter((one) => !isToolBar(one)).map((one) => ({ ...one, file })));
  const variables = new Map();
  for (const { name, value } of declarations) if (name.startsWith('--') && !variables.has(name)) variables.set(name, value);
  const [sizes, fonts, colors] = [new Set(), new Map(), new Map()];
  for (const { name, value, file, line } of declarations) {
    const property = name.toLowerCase();
    if (['font', 'font-size', 'font-family'].includes(property)) {
      const text = fillIn(value.replace(/\s*!important$/i, ''), variables);
      const font = text === null ? {} : { font: () => readFont(text), 'font-size': () => ({ size: text }), 'font-family': () => ({ families: text }) }[property]();
      const size = font.size && readSize(font.size);
      if (size) sizes.add(size);
      const family = font.families && firstFamily(font.families);
      if (family && !/^(?:inherit|initial|unset|revert)$/i.test(family) && !fonts.has(family.toLowerCase())) fonts.set(family.toLowerCase(), { family, file, line });
      if (text === null) fonts.set('', {}); // A typeface may be named, but not here.
    }
    for (const { text } of findColors(value)) {
      const found = KIT_COLORS.find(({ color }) => isSameColor(color, text));
      if (found && !colors.has(found.color)) colors.set(found.color, { ...found, text, file, line });
    }
  }
  return { hasStyles: declarations.length > 0, sizes: [...sizes], fonts, colors: [...colors.values()] };
}

// ---- The reasons

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const REJECTED = /\b(?:turned ?down|rejected|set ?aside|avoided|dismissed)\b/i;
/** What makes a name after it one that was not taken. */
const NOT = /\b(?:not|never|no|without|avoid|instead of|rather than|unlike)\b/i;

/** The texts of an object with their keys, one on each line. */
const flatten = (value, key = '') => (value !== null && typeof value === 'object'
  ? Object.entries(value).map(([name, one]) => flatten(one, Array.isArray(value) ? key : name)).join('\n\n') : `${key}: ${value}`);

/** The parts of a Markdown text that can hold a reason: without what it says was turned down. */
function reasonsIn(text) {
  let isRejected = false;
  return text.split(/\n\s*\n|\n(?=\s*(?:[-*|#]|\d+\.))/).flatMap((block) => {
    const heading = /^\s*#+(.*)/.exec(block);
    if (heading) isRejected = REJECTED.test(heading[1]);
    if (heading || isRejected) return [];
    return block.replace(/\s+/g, ' ').split(/(?<=[.;!?])\s+/).filter((sentence) => !REJECTED.test(sentence.replace(/([a-z])([A-Z])/g, '$1 $2')))
      .map((sentence) => sentence.split(NOT)[0]);
  }).join('\n');
}

const namesFont = (text, font) => new RegExp(`(?<![\\w-])${escaped(font)}(?![\\w-])`, 'i').test(text);
const givesReason = (text, font) => namesFont(text, font) || (SYSTEM_FONTS.has(font) && /\b(?:system|device|platform)\b/i.test(text));
const namesColor = (text, color) => findColors(text.replace(/["']/g, ' ')).some((one) => isSameColor(one.text, color));

function checkPrototype(node, { root, nodes, readText }, personality) {
  const { hasStyles, sizes, fonts, colors } = readLook(node, readText);
  if (!hasStyles) return [];
  const note = (message, { file = (node.data.files ?? [])[0], line = null } = {}) => ({ id: node.id, file, line, message, severity: 'note' });
  const reasons = `${reasonsIn(personality)}\n${reasonsIn(flatten(node.data.direction ?? ''))}`;
  const why = 'say in personality.md why it fits this product, or choose one that does';
  const prototypes = [...nodes.values()].filter(({ kind }) => kind === 'PROTO').flatMap(({ data }) => data.files ?? []);
  const isInCode = (isWanted) => isInStyles(root, isWanted, prototypes);
  const problems = [];
  if (sizes.length > MAX_SIZES) {
    problems.push(note(`has ${sizes.length} text sizes: ${cleanText(sizes.join(', '), 200)}. ${MAX_SIZES} are usually enough: merge those that are close`));
  }
  if (!fonts.size) problems.push(note(`names no typeface, so everybody gets the one of their browser: ${why}`));
  for (const [font, { family, ...place }] of fonts) {
    if (!DEFAULT_FONTS.has(font) || givesReason(reasons, font) || isInCode((css) => namesFont(css, font))) continue;
    problems.push(note(`uses ${cleanText(family, 60)}, which pages get when nobody chooses: ${why}`, place));
  }
  for (const { kit, text, ...place } of colors) {
    if (namesColor(reasons, text) || isInCode((css) => css.toLowerCase().includes(text.toLowerCase()))) continue;
    problems.push(note(`uses ${cleanText(text, 60)}, the color that ${kit} comes with: ${why}`, place));
  }
  return problems;
}

/** What makes a prototype look like any other. All of it can be right, so these are notes. */
function check(context) {
  const { changeType, nodes, readText } = context;
  if (!DESIGNED.includes(changeType)) return [];
  const personality = nodes.get('DOC-personality-root');
  const text = personality ? readText(personality.file) ?? '' : '';
  return [...nodes.values()].filter(({ kind, scope }) => kind === 'PROTO' && scope === 'feature').flatMap((node) => checkPrototype(node, context, text));
}

module.exports = { rule: 'looks', check };
