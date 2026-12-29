'use strict';

const { findColors, isSameColor, parseColor } = require('../color.cjs');
const { attributesIn, declarationsOf, isToolBar } = require('../css.cjs');
const { readExistingTokens } = require('../existing-tokens.cjs');
const { DESIGNED } = require('../gates.cjs');
const { cleanText } = require('../text.cjs');
const { LIMITS, colorKey, colorOf, isObject, knownColors, referenceIn, resolveToken, textOf } = require('../token-values.cjs');

/** The types of the format of the Design Tokens Community Group. */
const TYPES = ['color', 'dimension', 'fontFamily', 'fontWeight', 'duration', 'cubicBezier', 'number', 'strokeStyle', 'border', 'transition',
  'shadow', 'gradient', 'typography'];
const USES = Object.keys(LIMITS).join(', ');
const quote = (value) => cleanText(typeof value === 'string' ? value : JSON.stringify(value), 60);

// ---- The form of a token

/** What is wrong with one entry of `pairs`, or null. */
function explainPair(pair, nodes) {
  if (!isObject(pair) || typeof pair.on !== 'string') return `has a pair without "on": write { "on": "<ID of a TOK node>", "use": "text" }`;
  if (nodes.get(pair.on)?.kind !== 'TOK') return `stands on ${quote(pair.on)}, which is no token: give the ID of a TOK node`;
  if (!Object.hasOwn(LIMITS, pair.use)) return `has the use ${quote(pair.use ?? 'nothing')} in a pair: write one of ${USES}`;
  return null;
}

/** What is wrong with a token itself. The older form has only `value`, which can be anything. */
function formProblems({ data }, nodes) {
  const { $type, $value, value, pairs } = data;
  const problems = [];
  if ($type !== undefined && !TYPES.includes($type)) problems.push(`has the $type ${quote($type)}: write one of ${TYPES.join(', ')}`);
  if ($value !== undefined && $type === undefined) problems.push(`has a $value and no $type: write one of ${TYPES.join(', ')}`);
  if ($type !== undefined && ($value ?? null) === null) problems.push('has a $type and no $value: write the value');
  if ($value !== undefined && value !== undefined) problems.push('has both $value and the older "value": keep $value');
  if (pairs !== undefined && !Array.isArray(pairs)) problems.push('has "pairs" that are no list: write [{ "on": "<ID of a TOK node>", "use": "text" }]');
  if (Array.isArray(pairs)) problems.push(...pairs.map((pair) => explainPair(pair, nodes)).filter(Boolean));
  return problems;
}

/** What is wrong with the value of a token in the new form, or null. A value that cannot be read is no mistake by itself. */
function explainValue(node, nodes) {
  const { $type, $value } = node.data;
  if (($value ?? null) === null) return null;
  const { text, reason } = resolveToken(node, nodes);
  if (reason && (referenceIn(text) || /itself/.test(reason))) return `leads nowhere: ${cleanText(reason)}. Name a token that exists`;
  // Only what looks like a plain color can be called wrong.
  if ($type === 'color' && /^#|^\w*$/.test(text) && !/^currentcolor$/i.test(text) && !parseColor(text)) return `${quote(text)} is no color`;
  return null;
}

// ---- Raw colors in a prototype

/** Where the name of a color means that color. In "grid-area: red" it does not. */
const TAKES_NAMES = /color$|^(?:background|border|outline|column-rule|text-decoration|fill|stroke|box-shadow|text-shadow|filter|backdrop-filter)/i;
/** In a mask, black only means "visible". */
const MASK = /^(?:-webkit-)?mask/i;
const SVG_COLORS = ['fill', 'stroke', 'stop-color', 'flood-color', 'color', 'bgcolor'];

/** Colors by name count only where the property takes colors, or as the whole value of a variable. */
function colorsOf({ name, value }) {
  const isPlainName = name.startsWith('--') && parseColor(value) !== null;
  return findColors(value).filter(({ text }) => /[#(]/.test(text) || isPlainName || (TAKES_NAMES.test(name) && !name.startsWith('--')));
}

/** The dark theme and other places where a variable may have another value than its token. */
const isElsewhere = ({ inside }) => inside.some((place) => !/^@layer\b/i.test(place) && !/^(?::root|:host|html|body|,|\s)+$/i.test(place));

/** What a variable of the prototype says that the tokens do not, or null. */
function explainVariable(declaration, known, named) {
  // A theme has nodes of its own, so several can have this name.
  const tokens = named.get(declaration.name) ?? [];
  if (tokens.length && parseColor(declaration.value)) {
    if (isElsewhere(declaration) || tokens.some(({ text }) => isSameColor(declaration.value, text))) return null;
    return `${declaration.name} is ${quote(declaration.value)} here, and ${tokens[0].id} says ${quote(tokens[0].text)}: make them the same`;
  }
  const odd = colorsOf(declaration).find(({ text }) => !known.has(colorKey(text)));
  if (!odd || isElsewhere(declaration)) return null;
  return `${declaration.name} has the color ${quote(odd.text)}, which no token has: use a token, or add this one as a TOK node`;
}

function checkFile({ id }, file, text, { known, named }) {
  const problem = (severity, line, message) => ({ id, file, line, message, severity });
  const raw = new Map();
  const notes = [];
  for (const declaration of declarationsOf(file, text)) {
    const { name, line } = declaration;
    if (isToolBar(declaration) || MASK.test(name)) continue;
    if (name.startsWith('--')) {
      const message = explainVariable(declaration, known, named);
      if (message) notes.push(problem('note', line, message));
      continue;
    }
    for (const color of colorsOf(declaration)) {
      if (color.isMixed) notes.push(problem('note', line, `mixes ${quote(color.text)} into a color on the spot: a token could hold the result`));
      else if (raw.has(colorKey(color.text))) raw.get(colorKey(color.text)).lines.push(line);
      else raw.set(colorKey(color.text), { text: color.text, lines: [line] });
    }
  }
  for (const { value, line } of attributesIn(text, SVG_COLORS)) {
    if (/\.(?:html?|svg)$/i.test(file) && parseColor(value)?.alpha) {
      notes.push(problem('note', line, `has the raw color ${quote(value)} in an attribute. That is right in a logo or a picture; in an icon, use currentColor or a token`));
    }
  }
  const errors = [...raw].map(([key, { text: color, lines: [first, ...more] }]) => {
    const others = [...new Set(more)].filter((line) => line !== first);
    const also = others.length ? ` (also in line ${others.slice(0, 8).join(', ')}${others.length > 8 ? ' and more' : ''})` : '';
    const token = known.get(key);
    const advice = token
      ? `use ${token.data.name ? `var(${quote(token.data.name)})` : token.id}, which has this value`
      : 'no token has this value. Use one that is there, or add a TOK node';
    return problem('error', first, `writes the color "${quote(color)}" itself${also}: ${advice}`);
  });
  return [...errors, ...notes].sort((a, b) => a.line - b.line);
}

/** Colors that stand in the prototype themselves, although the design has tokens for colors. */
function checkPrototypes({ nodes, readText }) {
  const known = knownColors(nodes);
  if (!known.size) return [];
  const colors = [...nodes.values()].filter(({ kind, data }) => kind === 'TOK' && typeof data.name === 'string')
    .map((node) => ({ id: node.id, name: node.data.name, ...colorOf(node, nodes) })).filter(({ color }) => color);
  const named = Map.groupBy(colors, ({ name }) => name);
  return [...nodes.values()].filter(({ kind, scope }) => kind === 'PROTO' && scope === 'feature')
    .flatMap((node) => [...new Set(node.data.files ?? [])].flatMap((file) => checkFile(node, file, readText(file) ?? '', { known, named })));
}

// ---- The code

/** Whether two values are sure to differ: two colors, or two numbers with the same unit. */
function areDifferent(a, b) {
  if (parseColor(a) && parseColor(b)) return !isSameColor(a, b);
  const [one, other] = [a, b].map((text) => /^(-?(?:\d+(?:\.\d+)?|\.\d+))([a-z%]*)$/i.exec(text));
  return Boolean(one && other) && one[2].toLowerCase() === other[2].toLowerCase() && Number(one[1]) !== Number(other[1]);
}

/** Tokens with the name of one in the code and another value. */
function checkCode(own, { root, nodes }) {
  const named = own.filter(({ data }) => typeof data.name === 'string' && data.name);
  if (!named.length) return [];
  const prototypes = new Set([...nodes.values()].filter(({ kind }) => kind === 'PROTO').flatMap(({ data }) => data.files ?? []));
  const existing = new Map();
  for (const token of readExistingTokens(root)) {
    if (!prototypes.has(token.file)) existing.set(token.name, [...(existing.get(token.name) ?? []), token]);
  }
  const isWholePage = ({ where }) => where === null || where.startsWith('@theme');
  return named.flatMap((node) => {
    const inCode = existing.get(node.data.name) ?? [];
    const { text } = resolveToken(node, nodes);
    // One that holds only inside a component says nothing about the token.
    if (!inCode.some(isWholePage) || !inCode.every(({ value }) => areDifferent(value, text))) return [];
    const places = inCode.slice(0, 3).map(({ value, file, line }) => `${quote(value)} in ${file}:${line}`).join(' and ');
    return [{
      id: node.id, file: node.file, severity: 'note',
      message: `${quote(node.data.name)} is ${places}, and ${quote(text)} here: take the value of the code, unless a person decided to change it`,
    }];
  });
}

/** The tokens have a form that tools can read, and the prototypes and the code say the same as they do. */
function check(context) {
  const { slug, changeType, nodes } = context;
  const isProject = slug === 'project';
  const own = [...nodes.values()].filter(({ kind, scope }) => kind === 'TOK' && scope === (isProject ? 'project' : 'feature'));
  return [
    ...own.flatMap((node) => [...formProblems(node, nodes), explainValue(node, nodes)].filter(Boolean)
      .map((message) => ({ id: node.id, file: node.file, message, severity: 'error' }))),
    ...(DESIGNED.includes(changeType) ? checkPrototypes(context) : []),
    ...(isProject || DESIGNED.includes(changeType) ? checkCode(own, context) : []),
  ];
}

module.exports = { rule: 'tokens', check };
