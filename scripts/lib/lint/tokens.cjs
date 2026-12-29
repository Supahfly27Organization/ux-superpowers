'use strict';

const { SYSTEM, findColors, functionsAround, isSameColor, parseColor } = require('../color.cjs');
const { isToolBar } = require('../css.cjs');
const { readExistingTokens } = require('../existing-tokens.cjs');
const { DESIGNED } = require('../gates.cjs');
const { findStyles } = require('../style-source.cjs');
const { cleanText, lineFinder } = require('../text.cjs');
const { LIMITS, colorKey, colorOf, isObject, knownColors, referenceIn, resolveToken, textsOf } = require('../token-values.cjs');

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
  if ($type !== undefined && ($value ?? '') === '') problems.push('has a $type and no $value: write the value');
  if ($value !== undefined && value !== undefined) problems.push('has both $value and the older "value": keep $value');
  if (pairs !== undefined && !Array.isArray(pairs)) problems.push('has "pairs" that are no list: write [{ "on": "<ID of a TOK node>", "use": "text" }]');
  if (Array.isArray(pairs)) problems.push(...pairs.map((pair) => explainPair(pair, nodes)).filter(Boolean));
  return problems;
}

/** What is wrong with the value of a token in the new form as {severity, message}, or null. A value that cannot be read is no mistake by itself. */
function explainValue(node, nodes) {
  const { $type, $value } = node.data;
  if (($value ?? '') === '') return null;
  const { text, reason } = resolveToken(node, nodes);
  if (reason && (referenceIn(text) || /itself/.test(reason))) {
    return { severity: 'error', message: `leads nowhere: ${cleanText(reason)}. Name a token that exists` };
  }
  const lost = isObject($value) || Array.isArray($value) ? textsOf(node).map(referenceIn).find((id) => id && nodes.get(id)?.kind !== 'TOK') : null;
  if (lost) return { severity: 'error', message: `has a part that leads nowhere: ${cleanText(lost)} is no token. Name a token that exists` };
  if ($type !== 'color' || parseColor(text) || SYSTEM.has(text.toLowerCase())) return null;
  if (text.startsWith('#')) return { severity: 'error', message: `${quote(text)} is no color: after # there are 3, 4, 6 or 8 digits from 0 to f` };
  if (/^[\w-]+$/.test(text)) return { severity: 'note', message: `${quote(text)} is no color that is known here: check the spelling, or name a token as {<ID>}` };
  return null;
}

// ---- Raw colors in a prototype

/** The dark theme and other places where a variable may have another value than its token. */
const isElsewhere = ({ inside = [] }) => inside.some((place) => !/^@(?:layer|property)\b/i.test(place) && !/^(?::root|:host|html|body|,|\s)+$/i.test(place));

/** What a variable of the prototype says that the tokens do not, or null. */
function explainVariable(style, known, named) {
  const value = style.value.trim();
  // A theme has nodes of its own, so several can have this name.
  const tokens = named.get(style.name) ?? [];
  if (tokens.length && parseColor(value)) {
    if (isElsewhere(style) || tokens.some(({ text }) => isSameColor(value, text))) return null;
    return `${style.name} is ${quote(value)} here, and ${tokens[0].id} says ${quote(tokens[0].text)}: make them the same`;
  }
  const odd = findColors(value, { names: parseColor(value) !== null }).find(({ text }) => !known.has(colorKey(text)));
  if (!odd || isElsewhere(style)) return null;
  return `${style.name} has the color ${quote(odd.text)}, which no token has: use a token, or add this one as a TOK node`;
}

/** Why a raw color can be right in this place, or null when it is an error. */
function excuse({ value, place }, index) {
  const around = functionsAround(value, index);
  if (around.includes('var')) return 'is the fallback of a variable: nobody sees it as long as the variable is there, so it can go';
  if (around.includes('color-mix')) return 'is mixed into another color on the spot: a token could hold the result';
  return place === 'style' ? null : 'stands where it can be right, as in a picture, for print or in data. If people see it as a part of the design, use a token';
}

function checkFile({ id }, file, text, { known, named }) {
  const lineOf = lineFinder(text);
  const problem = (severity, line, message) => ({ id, file, line, message, severity });
  /** Every raw color once for each reason, with its lines. */
  const raw = new Map();
  const notes = [];
  for (const style of findStyles(file, text, { isShown: true })) {
    const { at, name, value, place, names, inside = [] } = style;
    if (isToolBar({ inside })) continue;
    if (name?.startsWith('--') || ['definition', 'variable'].includes(place)) {
      const message = name && explainVariable(style, known, named);
      if (message) notes.push(problem('note', lineOf(at), message));
      continue;
    }
    for (const { index, text: color } of findColors(value, { names })) {
      const isName = names === 'unsure' && /^\w+$/.test(color);
      const reason = excuse(isName ? { value, place: 'unsure' } : style, index);
      const key = `${colorKey(color)} ${reason}`;
      if (!raw.has(key)) raw.set(key, { color, reason, lines: [] });
      raw.get(key).lines.push(lineOf(at + index));
    }
  }
  const colors = [...raw.values()].map(({ color, reason, lines: [first, ...more] }) => {
    const others = [...new Set(more)].filter((line) => line !== first);
    const also = others.length ? ` (also in line ${others.slice(0, 8).join(', ')}${others.length > 8 ? ' and more' : ''})` : '';
    if (reason) return problem('note', first, `the color "${quote(color)}"${also} ${reason}`);
    const token = known.get(colorKey(color));
    const advice = token
      ? `use ${token.data.name ? `var(${quote(token.data.name)})` : token.id}, which has this value`
      : 'no token has this value. Use one that is there, or add a TOK node';
    return problem('error', first, `writes the color "${quote(color)}" itself${also}: ${advice}`);
  });
  return [...colors, ...notes].sort((a, b) => a.line - b.line);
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
function checkCode(own, { root, nodes, listFiles }) {
  const named = own.filter(({ data }) => typeof data.name === 'string' && data.name);
  if (!named.length) return [];
  const prototypes = new Set([...nodes.values()].filter(({ kind }) => kind === 'PROTO').flatMap(({ data }) => data.files ?? []));
  const existing = Map.groupBy(readExistingTokens(root, listFiles?.()).filter(({ file }) => !prototypes.has(file)), ({ name }) => name);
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
    ...own.flatMap((node) => [...formProblems(node, nodes).map((message) => ({ severity: 'error', message })), explainValue(node, nodes)].filter(Boolean)
      .map(({ severity, message }) => ({ id: node.id, file: node.file, message, severity }))),
    ...(DESIGNED.includes(changeType) ? checkPrototypes(context) : []),
    ...(isProject || DESIGNED.includes(changeType) ? checkCode(own, context) : []),
  ];
}

module.exports = { rule: 'tokens', check };
