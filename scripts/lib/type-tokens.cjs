'use strict';

const { isObject, referenceIn, resolveToken, rawOf, valueText } = require('./token-values.cjs');
const { REM, USES_NAME, fillIn, isCodeFont, partsOf, readKind, shorthandParts } = require('./type-values.cjs');

// Finds out which of a project's tokens are for type and corners, and what they are worth.

/** The kinds that a value can have, as in type-values.cjs. */
const KINDS = ['size', 'family', 'code', 'weight', 'height', 'corner'];
/** The fields of a token that holds a whole text style. */
const FIELDS = { fontSize: 'size', fontFamily: 'family', fontWeight: 'weight', lineHeight: 'height' };
const TYPES = { fontFamily: 'family', fontWeight: 'weight' };
const OPEN_TYPES = ['dimension', 'number', 'typography', undefined];

const TEXT = 'font|text|type|typography|title|heading|body|caption|label|display';
const SIZE_WORDS = new RegExp(`(?:${TEXT})[\\s._-]*size|size[\\s._-]*(?:of\\s+)?(?:the\\s+|an?\\s+)?(?:${TEXT})`, 'i');
const SIZE_NAME = /^\W*(?:font-?size|text|type|typography|fs|heading|h[1-6])(?:[._-]|$)/i;
const NO_SIZE = /gap|spac|padding|margin|inset|indent|width|height|leading|tracking|radi|corner|rounded|shadow|icon|offset|underline|decoration|border|stroke|colou?r|duration|blur|weight/i;
const FAMILY_WORDS = /font|typeface|family/i;
const FAMILY_NAME = /^\W*type-/i;
const NO_FAMILY = /size|weight|style|feature|variation|smooth|stretch|height|spac|tracking|src|url|synthesis|kerning|variant|colou?r/i;
/** Values of `font-display`. */
const NO_TYPEFACE = /^(?:swap|block|optional|fallback|auto|\w+:.*)$/i;

/** The kinds that a token has by its name, title and ID. */
function kindsByWords({ name = '', words }) {
  const own = name || words;
  const all = `${name} ${words}`;
  return [
    (SIZE_WORDS.test(all) || SIZE_NAME.test(name)) && !NO_SIZE.test(own) && 'size',
    (FAMILY_WORDS.test(all) || FAMILY_NAME.test(name)) && !NO_FAMILY.test(own) && 'family',
    /weight/i.test(own) && 'weight',
    /line[\s._-]*height|leading/i.test(own) && 'height',
    /radius|radii|corner|rounded/i.test(own) && 'corner',
  ].filter(Boolean);
}

/** The variables that a style uses, as a Map from name to the kinds for which it is used. "font" stands for all kinds in one. */
function usesIn(styles) {
  const uses = new Map();
  for (const { name, value } of styles) {
    if (!name || value.length > 500 || !value.includes('var(')) continue;
    for (const [kind, part] of [...partsOf(name, value), ...(name === 'font' ? [['font', /^\s*var\([^()]*\)\s*$/.test(value) ? value : '']] : [])]) {
      for (const [, variable] of part.matchAll(/var\(\s*(--[\w-]+)/g)) {
        if (!uses.has(variable)) uses.set(variable, new Set());
        uses.get(variable).add(kind);
      }
    }
  }
  return uses;
}

/** The parts of the value of a token as [[kinds, text]]. With `isWhole`, there is one, and the name of the token stands for it. */
function splitValue(raw, kinds) {
  const composite = isObject(raw) ? Object.entries(FIELDS).filter(([field]) => (raw[field] ?? '') !== '') : [];
  if (composite.length) return { isWhole: false, parts: composite.map(([field, kind]) => [[kind], valueText(raw[field])]) };
  // One value for each theme or step.
  if (isObject(raw) && raw.unit === undefined) return { isWhole: false, parts: Object.values(raw).map((one) => [kinds, valueText(one)]) };
  if (Array.isArray(raw) && !kinds.includes('family')) return { isWhole: false, parts: raw.map((one) => [kinds, valueText(one)]) };
  return { isWhole: true, parts: [[kinds, raw === null ? '' : valueText(raw)]] };
}

/** How long 1rem is in pixels, by the text sizes of the root element. Null when there are several, or one that depends on the device. */
function readRem(rootSizes) {
  const sizes = new Set(rootSizes.map((size) => {
    const [, number, unit] = /^([\d.]+)(px|%|em|rem)$/.exec(size.replace(/\s*!important$/i, '')) ?? [];
    return number ? Number(number) * { px: 1, '%': REM / 100, em: REM, rem: REM }[unit] : null;
  }));
  if (!sizes.size) return REM;
  return sizes.size === 1 ? [...sizes][0] : null;
}

function readJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** How many values of one variable count. Nobody has more themes. */
const MAX_VALUES = 8;

/**
 * What the project has a name for, as {rem, names, <kind>: {values, isKnown, isOpen}}. `values` is a Map from the key of type-values.cjs to
 * {label, text}. The label is null when the value is only a part of a token. For a variable that has the value only in a theme or under a
 * condition it says where. `isKnown` says that the project has tokens of this kind,
 * `isSure` that it is the project itself that has them, and not only a library that it sets variables for, and `isOpen` that one of them has a
 * value that cannot be read here. `elsewhere` is a Map from such a key to the variable that has the value only in a certain place. `inNodes`
 * counts the values from nodes. `names` are the names of all variables, in the code and in nodes.
 *
 * `nodes` are all nodes, `variables` the tokens in the code as [{name, value, isTheme, where}], with one entry for each value of a name, `elsewhere`
 * the variables that hold only in a certain place as [{name, value, where}], `styles` those of the project, whose use of a variable says what
 * it is for, and `rootSizes` the text sizes of the root element.
 */
function collectTypeTokens({ nodes, variables: all, elsewhere = [], styles, rootSizes }) {
  const rem = readRem(rootSizes);
  const usesOf = usesIn(styles);
  // Tailwind's `--font-sans: var(--font-sans)` only passes on what another file says.
  const variables = all.filter(({ name, value }) => value && !/^(?:initial|inherit|unset)$/.test(value) && !value.includes(`var(${name})`));
  const valuesOf = Map.groupBy(variables, ({ name }) => name);
  // One Map for the first value of each name, one for the second, and so on: a theme or a wide window has others.
  const most = Math.min(MAX_VALUES, Math.max(1, ...[...valuesOf.values()].map((list) => list.length)));
  const inCode = Array.from({ length: most }, (_, i) => new Map([...valuesOf].map(([name, list]) => [name, (list[i] ?? list[0]).value])));
  const kinds = Object.fromEntries(KINDS.map((kind) => [kind, { values: new Map(), elsewhere: new Map(), inNodes: 0, inCode: new Set(), inUse: new Set(), isOpen: false }]));

  /** Every value that a text can have. Null stands for one that nobody can read here. */
  const resolve = (text) => {
    const id = referenceIn(text);
    const { text: found, reason } = id && nodes.has(id) ? resolveToken(nodes.get(id), nodes) : { text: id ? inCode[0].get(id) ?? '' : text };
    if (reason) return [null];
    return found.includes('var(') ? [...new Set(inCode.map((values) => fillIn(found, values)))] : [fillIn(found, inCode[0])];
  };
  const addValue = (source, label, { kind: one, text, isDerived = false }) => {
    const { isNode, isTrusted } = source;
    const found = text && !(one === 'family' && NO_TYPEFACE.test(text)) ? readKind(one, text, rem) : [];
    if (source.isElsewhere) {
      for (const { kind, key } of found) if (!kinds[kind].elsewhere.has(key)) kinds[kind].elsewhere.set(key, label ?? source.name);
      return;
    }
    for (const { kind, key } of found) {
      if (isNode) kinds[kind].inNodes += 1;
      // By name, because one variable can have a value for each theme.
      if (!isNode) kinds[kind].inCode.add(source.name);
      if (isTrusted) kinds[kind].inUse.add(source.name);
      const old = kinds[kind].values.get(key);
      if (!old?.label || (old.isDerived && label && !isDerived)) kinds[kind].values.set(key, { label, text, isDerived });
    }
    if (text === null || text === '' || (!found.length && USES_NAME.test(text))) {
      const kind = one === 'family' && isCodeFont(source.name?.replaceAll('-', ' ') ?? '') ? 'code' : one;
      // Where nodes say what there is, a variable that nobody can read here changes nothing.
      if (isNode || !kinds[kind].inNodes) kinds[kind].isOpen = true;
    }
  };
  const add = (source, label) => {
    // An icon font takes the size of an icon as its text size.
    const uses = [...usesOf.get(source.name) ?? []].filter((kind) => kind !== 'size' || !NO_SIZE.test(source.name));
    const own = TYPES[source.type] ? [TYPES[source.type]] : [...new Set([...kindsByWords(source), ...uses])];
    const { isWhole, parts } = splitValue(source.raw, own);
    for (const [wanted, written] of parts) {
      for (const [i, text] of (wanted.length ? resolve(written) : []).entries()) {
        // A name such as "--font-title" can stand for a whole `font`.
        const all = text && ['family', 'size', 'font'].some((kind) => wanted.includes(kind)) ? shorthandParts(text) : [];
        if (all.length) all.forEach(([kind, part]) => addValue(source, null, { kind, text: part }));
        else wanted.filter((kind) => kind !== 'font').forEach((kind) => addValue(source, isWhole ? label : null, { kind, text, isDerived: i > 0 }));
      }
    }
  };

  for (const node of nodes.values()) {
    const { $type: type, name, title, values } = node.data;
    if (node.kind !== 'TOK' || !(OPEN_TYPES.includes(type) || TYPES[type])) continue;
    const css = typeof name === 'string' ? name : undefined;
    // The four letters at the end of an ID say nothing.
    const words = `${title} ${node.id.replace(/^TOK-|-[a-z2-7]{4}$/g, '')}`;
    add({ name: css, words, type, raw: rawOf(node) ?? values ?? null, isNode: true, isTrusted: true }, `${node.id}${css ? ` (${css})` : ''}`);
  }
  // Those of the whole page first, so that their name is the one that is given.
  for (const { name, value, isTheme, where } of variables.toSorted((a, b) => Boolean(a.where) - Boolean(b.where))) {
    add({ name, words: '', raw: value.startsWith('{"') ? readJson(value) : value, isTrusted: isTheme || usesOf.has(name) }, where ? `${name} in ${where}` : name);
  }
  for (const { name, value, where } of elsewhere) add({ name, words: '', raw: value, isElsewhere: true }, `${name} in ${where}`);
  for (const [kind, one] of Object.entries(kinds)) {
    // A single size in the code can be that of one place. Two are a scale.
    const enough = kind === 'size' ? 2 : 1;
    one.isKnown = one.inNodes > 0 || one.isOpen || one.inCode.size >= enough;
    one.isSure = one.inNodes > 0 || one.inUse.size >= enough;
  }
  const inNodes = [...nodes.values()].flatMap(({ kind, data }) => (kind === 'TOK' && typeof data.name === 'string' ? [data.name] : []));
  return { rem, names: new Set([...all.map(({ name }) => name), ...inNodes]), ...kinds };
}

module.exports = { KINDS, collectTypeTokens, kindsByWords };
