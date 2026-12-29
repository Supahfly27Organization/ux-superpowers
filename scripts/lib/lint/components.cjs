'use strict';

const path = require('node:path');
const { findColors, functionsAround } = require('../color.cjs');
const { DESIGNED } = require('../gates.cjs');
const { matchGlob } = require('../paths.cjs');
const { findStyles, isTokenFile } = require('../style-source.cjs');
const { lineFinder } = require('../text.cjs');
const { colorKey, isObject, knownColors } = require('../token-values.cjs');
const { typeProblems } = require('../type-problems.cjs');

/** The types of work in which something can be missing. "unknown" is a feature.json that cannot be used. */
const COMPLETE = [...DESIGNED, 'unknown', 'project'];
const FIELDS = ['props', 'variants', 'states', 'reuses', 'searched'];
const REM = 16;
/** Up to here a distance is a line or a correction, not spacing. */
const HAIRLINE = 2;

const SPACING = /^(?:margin|padding|gap|row-gap|column-gap|grid-gap|(?:margin|padding)-[a-z-]+)$/;
const SPACING_NAME = /spac|gap|gutter|margin|padding|inset/i;
const LENGTH = /(?<![\w.#$-])-?(\d+(?:\.\d*)?|\.\d+)(px|rem)(?![\w%])/g;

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

/** A second value for a token that is missing, or a shade of a token. */
const isDerived = (value, index) => functionsAround(value, index).some((name) => ['var', 'color-mix'].includes(name));

/** The raw colors of a file, one entry for each color and severity, with all its lines. */
function colorProblems({ id, file, styles, lineOf }, { isStrict, known }) {
  if (styles.every(({ place }) => ['definition', 'variable'].includes(place))) return []; // It holds only tokens.
  const found = new Map();
  for (const { at, value, place, names } of styles.filter((style) => style.place !== 'definition')) {
    for (const { index, text } of findColors(value, { names })) {
      const isName = names === 'unsure' && /^\w+$/.test(text);
      const isSure = isStrict && place === 'style' && !isName && !isDerived(value, index);
      const severity = isSure ? 'error' : 'note';
      const key = `${severity} ${colorKey(text)}`;
      if (!found.has(key)) found.set(key, { severity, text, lines: new Set() });
      found.get(key).lines.add(lineOf(at + index));
    }
  }
  return [...found.values()].map(({ severity, text, lines: [line, ...others] }) => {
    const token = known.get(colorKey(text));
    const { name } = token?.data ?? {};
    const also = others.length ? `, also in ${others.length === 1 ? 'line' : 'lines'} ${quoteList(others)}` : '';
    const advice = token ? `it is the value of ${token.id}${typeof name === 'string' ? ` (${name})` : ''}. Use the name`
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
      id, file, text, styles: findStyles(file, text), holdsTokens: tokenFiles.has(file) || isTokenFile(file, text), lineOf: lineFinder(text),
    }];
  }));
}

/** One note for each file that takes its look from a style file beside it that nobody reads, because no component lists it. */
function moduleProblems(files, listed, readText) {
  return files.flatMap(({ id, file, text, lineOf }) => {
    const found = [...text.matchAll(/(?:\bfrom|\bimport|\brequire\()\s*["'](\.{1,2}\/[^"'\n]{1,300}\.module\.(?:css|pcss|scss|less))["']/g)]
      .map(({ 1: name, index }) => ({ at: index, name: path.posix.join(path.posix.dirname(file), name) }))
      .filter(({ name }) => !listed.has(name) && readText(name));
    if (!found.length) return [];
    const names = quoteList([...new Set(found.map(({ name }) => name))]);
    return [{ id, file, line: lineOf(found[0].at), severity: 'note', message: `imports ${names}, which no component lists, so nobody checks what it says. Add it to "files"` }];
  });
}

/** The components that the run is about, their files, and those of the files that hold no tokens themselves. */
function readCode(context) {
  const { slug, changeType, nodes } = context;
  const scope = slug === 'project' ? 'project' : 'feature';
  const all = [...nodes.values()];
  const components = all.filter((node) => node.scope === scope && node.kind === 'PCMP');
  const tokens = all.filter(({ kind }) => kind === 'TOK');
  const tokenFiles = new Set(tokens.flatMap(({ data }) => data.files ?? []).map(normalize));
  const files = readFiles(components, context, tokenFiles);
  return { all, components, tokens, files, inCode: files.filter(({ holdsTokens }) => !holdsTokens), isStrict: COMPLETE.includes(changeType), known: knownColors(nodes) };
}

/**
 * The code of a component uses the names of tokens, and its contract says where an existing component was looked for.
 * Only what is certainly shown is an error: a raw color, a foreign text size and a foreign typeface.
 */
function check(context) {
  const { all, components, tokens, files, inCode, isStrict, known } = readCode(context);
  const allowed = spacingValues(tokens, files);
  const listed = new Set(all.filter(({ kind }) => kind === 'PCMP').flatMap(({ data }) => data.files ?? []).map(normalize));
  return [
    ...(isStrict ? [...contractProblems(components), ...moduleProblems(files, listed, context.readText)] : []),
    ...inCode.flatMap((file) => [...colorProblems(file, { isStrict, known }), ...(allowed.size ? spacingProblem(file, allowed) : [])]),
    ...typeProblems(files, inCode, { ...context, isStrict }),
  ];
}

/** The colors alone. Text sizes and typefaces need every variable of the project, and nobody waits for that after an edit. */
function afterEdit(context) {
  const { inCode, isStrict, known } = readCode(context);
  return inCode.flatMap((file) => colorProblems(file, { isStrict, known }));
}

module.exports = { rule: 'components', check, afterEdit, colorProblems, spacingProblem, spacingValues };
