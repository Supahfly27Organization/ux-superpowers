'use strict';

const path = require('node:path');
const { DESIGNED } = require('../gates.cjs');
const { matchGlob } = require('../paths.cjs');
const { colorsIn, sameSpelling } = require('../raw-colors.cjs');
const { findStyles, isTokenFile } = require('../style-source.cjs');

/** The types of work in which something can be missing. "unknown" is a feature.json that cannot be used. */
const COMPLETE = [...DESIGNED, 'unknown', 'project'];
const FIELDS = ['props', 'variants', 'states', 'reuses', 'searched'];
const REM = 16;
/** Up to here a distance is a line or a correction, not spacing. */
const HAIRLINE = 2;

const SPACING = /^(?:margin|padding|gap|row-gap|column-gap|grid-gap|(?:margin|padding)-[a-z-]+)$/;
const SPACING_NAME = /spac|gap|gutter|margin|padding|inset/i;
const LENGTH = /(?<![\w.#$-])-?(\d+(?:\.\d*)?|\.\d+)(px|rem)(?![\w%])/g;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const textsOf = (value) => (Array.isArray(value) ? value.filter((one) => typeof one === 'string' && one.trim()) : []);
const isTexts = (value) => Array.isArray(value) && value.every((one) => typeof one === 'string');
/** True for a field of a contract in its form: a list of texts, and for "props" an object with a text for each. */
const isInForm = (name, value) => isTexts(value) || (name === 'props' && isObject(value) && isTexts(Object.values(value)));
const normalize = (file) => path.posix.normalize(file.trim().replaceAll('\\', '/'));
const toPixels = (number, unit) => Number(number) * (unit === 'rem' ? REM : 1);
const lengthsIn = (text) => [...text.matchAll(LENGTH)].map(([, number, unit]) => toPixels(number, unit));
const quoteList = (list, limit = 4) => `${list.slice(0, limit).join(', ')}${list.length > limit ? ` and ${list.length - limit} more` : ''}`;

// ---- The contract

/** What is wrong with the contract of one component. Without a contract it is counted by contractProblems. */
function checkContract({ id, file, data }) {
  const { contract, files = [] } = data;
  const problem = (severity, message) => ({ id, file, message, severity });
  if (!isObject(contract)) return [problem('error', `its contract must be an object with ${FIELDS.join(', ')}`)];
  const found = [];
  let asked = FIELDS;
  const own = files.map(normalize);
  const isExtended = textsOf(contract.reuses).some((one) => own.includes(normalize(one)));
  if (!textsOf(contract.searched).length && !isExtended) {
    found.push(problem('error', 'its contract does not say where you looked for a component that exists: search, and name the places in '
      + '"searched". If the component itself was there before, name its file in "reuses"'));
    asked = FIELDS.filter((name) => name !== 'searched');
  }
  const missing = FIELDS.filter((name) => name !== 'searched' && contract[name] === undefined);
  if (missing.length) found.push(problem('note', `its contract says nothing about ${missing.join(', ')}. Write [] for "none"`));
  const others = asked.filter((name) => contract[name] !== undefined && !isInForm(name, contract[name]));
  if (others.length) found.push(problem('note', `its contract has a field in another form: ${others.join(', ')}. Write "props" as an object with a text for each, and the others as lists of texts`));
  return found;
}

/** The problems of all contracts. Components without one can be older than contracts, so together they are one note for a file. */
function contractProblems(components) {
  const without = Map.groupBy(components.filter(({ data }) => data.contract === undefined), ({ file }) => file);
  const notes = [...without].map(([file, list]) => ({
    id: null,
    file,
    message: `no contract yet: ${quoteList(list.map(({ id }) => id), 10)}. That is no fault in finished work. `
      + 'Add it when you build or change one of them',
    severity: 'note',
  }));
  return [...components.filter(({ data }) => data.contract !== undefined).flatMap(checkContract), ...notes];
}

// ---- Tokens

/** Every text and number in the fields of a token, except those that explain it. */
function valuesOf({ data }) {
  const { id, kind, title, deps, notes, rationale, comment, name, files, ...rest } = data;
  const flat = (value) => {
    if (typeof value?.value === 'number' && typeof value.unit === 'string') return [`${value.value}${value.unit}`];
    return isObject(value) || Array.isArray(value) ? Object.values(value).flatMap(flat) : [value];
  };
  return flat(rest).filter((value) => ['string', 'number'].includes(typeof value));
}

/** How a message names the tokens by their color, as a Map from color to name. */
function colorNames(tokens) {
  return new Map(tokens.flatMap((node) => valuesOf(node).filter((value) => typeof value === 'string').flatMap((value) => {
    const color = value.trim();
    const [found] = colorsIn(color, { names: true });
    const { name } = node.data;
    return found?.text === color ? [[sameSpelling(color), typeof name === 'string' ? `${node.id} (${name})` : node.id]] : [];
  })));
}

/** The distances in pixels that the project has a name for. Empty when nobody said what the spacing is. */
function spacingValues(tokens, files) {
  const nodes = tokens.filter(({ id, data }) => SPACING_NAME.test(`${id} ${data.title} ${JSON.stringify(data.name ?? '')}`))
    .flatMap((node) => valuesOf(node).flatMap((value) => (typeof value === 'number' ? [value] : lengthsIn(value))));
  const definitions = files.flatMap(({ styles }) => styles)
    .filter(({ name, place }) => ['definition', 'variable'].includes(place) && SPACING_NAME.test(name ?? ''))
    .flatMap(({ value }) => lengthsIn(value));
  return new Set([...nodes, ...definitions]);
}

// ---- The code

/** The names of the functions around a place in a value. */
function functionsAround(value, index) {
  const open = [];
  for (const { 0: text, 1: name } of value.slice(0, index).matchAll(/(?<![\w-])([\w-]*)\(|\)/g)) {
    if (text === ')') open.pop();
    else open.push(name.toLowerCase());
  }
  return open;
}

/** A second value for a token that is missing, or a shade of a token. */
const isDerived = (value, index) => functionsAround(value, index).some((name) => ['var', 'color-mix'].includes(name));

/** The raw colors of a file, one entry for each color and severity, with all its lines. */
function colorProblems({ id, file, styles, lineOf }, { isStrict, known }) {
  if (styles.every(({ place }) => ['definition', 'variable'].includes(place))) return []; // It holds only tokens.
  const found = new Map();
  for (const { at, value, place, names } of styles.filter((style) => style.place !== 'definition')) {
    for (const { index, text } of colorsIn(value, { names })) {
      const isName = names === 'unsure' && /^\w+$/.test(text);
      const isSure = isStrict && place === 'style' && !isName && !isDerived(value, index);
      const severity = isSure ? 'error' : 'note';
      const key = `${severity} ${sameSpelling(text)}`;
      if (!found.has(key)) found.set(key, { severity, text, lines: new Set() });
      found.get(key).lines.add(lineOf(at + index));
    }
  }
  return [...found.values()].map(({ severity, text, lines: [line, ...others] }) => {
    const token = known.get(sameSpelling(text));
    const also = others.length ? `, also in ${others.length === 1 ? 'line' : 'lines'} ${quoteList(others)}` : '';
    const advice = token ? `it is the value of ${token}. Use the name`
      : 'use the name of a token. If none fits, a person decides on a new one';
    const when = severity === 'note' ? 'if people see it, ' : '';
    return { id, file, line, severity, message: `has the raw color ${text}${also}: ${when}${advice}` };
  });
}

/** One note about all distances of a file that no token has. */
function spacingProblem({ id, file, styles, lineOf }, allowed) {
  const others = styles.filter(({ name, place }) => place !== 'definition' && SPACING.test(name ?? '')).flatMap(({ at, value }) => {
    // Numbers in a calculation are corrections of a value that has a name.
    const plain = value.replace(/(?<![\w-])[\w-]*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, (text) => ' '.repeat(text.length));
    return [...plain.matchAll(LENGTH)].filter(([, number, unit]) => {
      const pixels = toPixels(number, unit);
      return pixels > HAIRLINE && !allowed.has(pixels);
    }).map(({ 0: text, index }) => ({ text: text.replace(/^-/, ''), at: at + index }));
  });
  if (!others.length) return [];
  const texts = [...new Set(others.map(({ text }) => text))];
  const message = `has spacing that no token has: ${quoteList(texts)}. Use a token where one fits`;
  return [{ id, file, line: lineOf(others[0].at), message, severity: 'note' }];
}

/** A function that gives the number of the line of a place in the text. */
function lineFinder(text) {
  const starts = [0, ...[...text.matchAll(/\n/g)].map(({ index }) => index + 1)];
  return (at) => {
    let [low, high] = [0, starts.length];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (starts[middle] <= at) low = middle;
      else high = middle;
    }
    return low + 1;
  };
}

/** The files that these components list, each once, with the styles in it. A file that does not exist yet is left out. */
function readFiles(components, { config, readText }, tokenFiles) {
  const seen = new Set();
  return components.flatMap(({ id, data }) => (data.files ?? []).flatMap((listed) => {
    const file = normalize(listed);
    if (seen.has(file)) return [];
    seen.add(file);
    if (config.ui.exclude.some((glob) => matchGlob(file, glob))) return [];
    const text = readText(file);
    if (!text) return [];
    return [{
      id, file, styles: findStyles(file, text), holdsTokens: tokenFiles.has(file) || isTokenFile(file, text), lineOf: lineFinder(text),
    }];
  }));
}

/**
 * The code of a component uses the names of tokens, and its contract says where an existing component was looked for.
 * Only a color that is certainly shown is an error.
 */
function check(context) {
  const { slug, changeType, nodes } = context;
  const scope = slug === 'project' ? 'project' : 'feature';
  const all = [...nodes.values()];
  const components = all.filter((node) => node.scope === scope && node.kind === 'PCMP');
  const tokens = all.filter(({ kind }) => kind === 'TOK');
  const tokenFiles = new Set(tokens.flatMap(({ data }) => data.files ?? []).map(normalize));
  const isStrict = COMPLETE.includes(changeType);

  const files = readFiles(components, context, tokenFiles);
  const known = colorNames(tokens);
  const allowed = spacingValues(tokens, files);
  const inCode = files.filter(({ holdsTokens }) => !holdsTokens).flatMap((file) => [
    ...colorProblems(file, { isStrict, known }),
    ...(allowed.size ? spacingProblem(file, allowed) : []),
  ]);
  return [...(isStrict ? contractProblems(components) : []), ...inCode];
}

module.exports = { rule: 'components', check, afterEdit: true };
