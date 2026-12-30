'use strict';

const { findColors, parseColor } = require('./color.cjs');

/** The least contrast of WCAG 2.2 AA by what the color is used for. Large text has 24 pixels, or 18.66 pixels and bold. */
const LIMITS = { text: 4.5, 'large-text': 3, ui: 3 };

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** A color of the format of the Design Tokens Community Group as CSS, such as {colorSpace: "oklch", components: [0.6, 0.1, 250]}. */
function colorText({ colorSpace, components, alpha = 1 }) {
  const [a, b, c] = components;
  if (colorSpace === 'srgb') return `rgb(${[a, b, c].map((part) => (part === 'none' ? part : `${part * 100}%`)).join(' ')} / ${alpha})`;
  const name = ['hsl', 'hwb', 'lab', 'lch', 'oklab', 'oklch'].includes(colorSpace) ? colorSpace : `color(${colorSpace}`;
  return `${name}${name.includes('(') ? ' ' : '('}${[a, b, c].join(' ')} / ${alpha})`;
}

/** The value of a token as it would stand in CSS, or as JSON if it has no such form. */
function valueText(value) {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value) && value.every((part) => ['string', 'number'].includes(typeof part))) return value.join(', ');
  if (isObject(value)) {
    if (typeof value.colorSpace === 'string' && Array.isArray(value.components)) return colorText(value);
    if (typeof value.unit === 'string') return `${value.value}${value.unit}`;
  }
  return JSON.stringify(value) ?? '';
}

/** What a TOK node holds, from the new field `$value` or the older `value`. */
const rawOf = ({ data: { $value, value } }) => $value ?? value ?? null;

/** The same as CSS. Empty when it holds nothing. */
const textOf = (node) => (rawOf(node) === null ? '' : valueText(rawOf(node)));

/** The ID in "{TOK-ink-aaaa}", or null. */
const referenceIn = (text) => /^\{\s*([^{}\s]+)\s*\}$/.exec(text)?.[1] ?? null;

const LOOP = { reason: 'the tokens lead back to itself' };
/** What was found for each Map of nodes: {size, byName, ends}. A chain of tokens would be read again for each of its tokens otherwise. */
const found = new WeakMap();

/** `byName` holds the tokens by the name of their variable, `ends` where each token leads. Both are made anew when nodes were added. */
function lookIn(nodes) {
  if (found.get(nodes)?.size !== nodes.size) {
    const byName = Map.groupBy([...nodes.values()].filter(({ kind }) => kind === 'TOK'), ({ data }) => data.name);
    found.set(nodes, { size: nodes.size, byName, ends: new Map() });
  }
  return found.get(nodes);
}

/** The token that a text names, as {next} or as {reason} when there is none. A text that names none gives {}. */
function follow(text, nodes) {
  const id = referenceIn(text);
  if (id) {
    const next = nodes.get(id);
    return next?.kind === 'TOK' ? { next } : { reason: `${id} is no token` };
  }
  const [, name] = /^var\(\s*(--[^\s,()]+)\s*\)$/.exec(text) ?? [];
  if (!name) return {};
  const [next, ...others] = lookIn(nodes).byName.get(name) ?? [];
  if (!next) return { reason: `no token has the name of ${text}` };
  return others.length ? { reason: `several tokens have the name of ${text}` } : { next };
}

/**
 * The value of a TOK node after following the tokens that it names by "{<ID>}" or var(<name>), as {text}, or as {text, reason} when that
 * leads nowhere. The nodes must not change after the first call for them.
 */
function resolveToken(node, nodes) {
  const { ends } = lookIn(nodes);
  const seen = new Set();
  let at = node;
  while (!ends.has(at)) {
    if (seen.has(at)) {
      ends.set(at, LOOP);
      break;
    }
    seen.add(at);
    const text = textOf(at);
    // A value with parts can look like a reference as JSON.
    const { next, reason } = typeof rawOf(at) === 'string' ? follow(text, nodes) : {};
    if (!next) ends.set(at, reason ? { text, reason } : { text });
    else at = next;
  }
  const end = ends.get(at);
  for (const one of seen) ends.set(one, end);
  return end === LOOP ? { text: textOf(node), ...LOOP } : { ...end };
}

/** Why a value that is no plain color cannot be compared with others. */
function explainColor(text) {
  if (!text) return 'it has no value';
  if (/^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(text)) return 'a gradient has more than one color';
  if (/^(?:url|image-set)\(/i.test(text)) return 'an image has more than one color';
  return `${text} cannot be turned into one color here`;
}

/** The color of a TOK node as {text, color}, or as {text, reason} when nobody can say here which color it is. */
function colorOf(node, nodes) {
  const { text, reason } = resolveToken(node, nodes);
  const color = reason ? null : parseColor(text);
  return color ? { text, color } : { text, reason: reason ?? explainColor(text) };
}

/** A text that is equal for two notations of the same color. */
const colorKey = (text) => {
  const color = parseColor(text);
  return color ? [color.r, color.g, color.b, color.alpha].map((part) => Math.round(part * 255)).join() : text.toLowerCase().replace(/\s+/g, ' ');
};

/** The texts in the value of a TOK node: one, or several when it has parts or a value for each theme. */
function textsOf(node) {
  const flat = (one) => (one !== null && typeof one === 'object' && typeof one.colorSpace !== 'string' ? Object.values(one).flatMap(flat) : [valueText(one)]);
  return rawOf(node) === null ? [] : flat(rawOf(node));
}

/** True for a token that stands for a color, also with one for each theme. Its name can be used as a color, that of a shadow cannot. */
function isColorToken(node) {
  const { $type = 'color' } = node.data;
  return $type === 'color' && !Array.isArray(rawOf(node)) && textsOf(node).every((text) => parseColor(text) || referenceIn(text));
}

/**
 * Every color in the values of the tokens, as a Map from colorKey() to the first token that stands for it, or to null when it is only
 * a part of others, such as a shadow.
 */
function knownColors(nodes) {
  const known = new Map();
  for (const node of [...nodes.values()].filter(({ kind }) => kind === 'TOK')) {
    const token = isColorToken(node) ? node : null;
    for (const { text } of textsOf(node).flatMap((one) => findColors(one, { names: true }))) {
      known.set(colorKey(text), known.get(colorKey(text)) ?? token);
    }
  }
  return known;
}

module.exports = { LIMITS, colorKey, colorOf, isObject, knownColors, rawOf, referenceIn, resolveToken, textOf, textsOf, valueText };
