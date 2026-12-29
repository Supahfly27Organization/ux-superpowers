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

/** What a TOK node holds as CSS, from the new field `$value` or the older `value`. Empty when it holds nothing. */
const textOf = ({ data: { $value, value } }) => (($value ?? value) == null ? '' : valueText($value ?? value));

/** The ID in "{TOK-ink-aaaa}", or null. */
const referenceIn = (text) => /^\{\s*([^{}\s]+)\s*\}$/.exec(text)?.[1] ?? null;

/** The token that a text names, as {next} or as {reason} when there is none. A text that names none gives {}. */
function follow(text, nodes) {
  const id = referenceIn(text);
  if (id) {
    const next = nodes.get(id);
    return next?.kind === 'TOK' ? { next } : { reason: `${id} is no token` };
  }
  const [, name] = /^var\(\s*(--[^\s,()]+)\s*\)$/.exec(text) ?? [];
  if (!name) return {};
  const [next, ...others] = [...nodes.values()].filter(({ kind, data }) => kind === 'TOK' && data.name === name);
  if (!next) return { reason: `no token has the name of ${text}` };
  return others.length ? { reason: `several tokens have the name of ${text}` } : { next };
}

/**
 * The value of a TOK node after following the tokens that it names by "{<ID>}" or var(<name>), as {text}, or as {text, reason} when that
 * leads nowhere.
 */
function resolveToken(node, nodes) {
  const seen = new Set();
  for (let at = node; ;) {
    if (seen.has(at)) return { text: textOf(node), reason: 'the tokens lead back to itself' };
    seen.add(at);
    const text = textOf(at);
    const { next, reason } = follow(text, nodes);
    if (!next) return reason ? { text, reason } : { text };
    at = next;
  }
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

/** The texts in the value of a TOK node: one, or several when it has a value for each theme. */
function textsOf({ data: { $value, value } }) {
  const flat = (one) => (one !== null && typeof one === 'object' && typeof one.colorSpace !== 'string' ? Object.values(one).flatMap(flat) : [valueText(one)]);
  return ($value ?? value) == null ? [] : flat($value ?? value);
}

/** Every color in the values of the tokens, as a Map from colorKey() to the first node with it. A token that is only this color comes first. */
function knownColors(nodes) {
  const known = new Map();
  const tokens = [...nodes.values()].filter(({ kind }) => kind === 'TOK').flatMap((node) => textsOf(node).map((text) => ({ node, text })));
  const isPlain = ({ text }) => parseColor(text) !== null;
  for (const { node, text } of [...tokens.filter(isPlain), ...tokens.filter((one) => !isPlain(one))]) {
    for (const { text: color } of findColors(text, { names: true })) if (!known.has(colorKey(color))) known.set(colorKey(color), node);
  }
  return known;
}

module.exports = { LIMITS, colorKey, colorOf, isObject, knownColors, referenceIn, resolveToken, textOf, valueText };
