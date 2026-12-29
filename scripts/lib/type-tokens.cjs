'use strict';

const { isObject, referenceIn, resolveToken, rawOf, valueText } = require('./token-values.cjs');
const { REM, USES_NAME, fillIn, isCodeFont, partsOf, readKind } = require('./type-values.cjs');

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

/** The variables that a style uses, as a Map from name to the kinds for which it is used. */
function usesIn(styles) {
  const uses = new Map();
  for (const { name, value } of styles) {
    if (!name || value.length > 500 || !value.includes('var(')) continue;
    for (const [kind, part] of partsOf(name, value)) {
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

/**
 * What the project has a name for, as {rem, names, <kind>: {values, isKnown, isOpen}}. `values` is a Map from the key of type-values.cjs to
 * {label, text}. The label is null when the value is only a part of a token. `isKnown` says that the project has tokens of this kind, and
 * `isOpen` that one of them has a value that cannot be read here.
 *
 * `nodes` are all nodes, `variables` the tokens in the code as [{name, value}], `styles` those of the components, whose use of a variable
 * says what it is for, and `rootSizes` the text sizes of the root element.
 */
function collectTypeTokens({ nodes, variables: all, styles, rootSizes }) {
  const rem = readRem(rootSizes);
  const uses = usesIn(styles);
  // Tailwind's `--font-sans: var(--font-sans)` only passes on what another file says.
  const variables = all.filter(({ name, value }) => value && !/^(?:initial|inherit|unset)$/.test(value) && !value.includes(`var(${name})`));
  const inCode = new Map(variables.map(({ name, value }) => [name, value]));
  const kinds = Object.fromEntries(KINDS.map((kind) => [kind, { values: new Map(), inNodes: 0, isOpen: false }]));

  const resolve = (text) => {
    const id = referenceIn(text);
    if (!id) return fillIn(text, inCode);
    const { text: found, reason } = nodes.has(id) ? resolveToken(nodes.get(id), nodes) : { text: inCode.get(id) ?? '' };
    return reason ? null : fillIn(found, inCode);
  };
  const add = (source, label, isNode) => {
    const own = TYPES[source.type] ? [TYPES[source.type]] : [...new Set([...kindsByWords(source), ...uses.get(source.name) ?? []])];
    const { isWhole, parts } = splitValue(source.raw, own);
    for (const [wanted, written] of parts) {
      const text = resolve(written);
      for (const one of wanted) {
        const found = text && !(one === 'family' && NO_TYPEFACE.test(text)) ? readKind(one, text, rem) : [];
        for (const { kind, key } of found) {
          if (isNode) kinds[kind].inNodes += 1;
          if (!kinds[kind].values.get(key)?.label) kinds[kind].values.set(key, { label: isWhole ? label : null, text });
        }
        if (text === null || text === '' || (!found.length && USES_NAME.test(text))) {
          const kind = one === 'family' && isCodeFont(source.name?.replaceAll('-', ' ') ?? '') ? 'code' : one;
          // Where nodes say what there is, a variable that nobody can read here changes nothing.
          if (isNode || !kinds[kind].inNodes) kinds[kind].isOpen = true;
        }
      }
    }
  };

  for (const node of nodes.values()) {
    const { $type: type, name, title, values } = node.data;
    if (node.kind !== 'TOK' || !(OPEN_TYPES.includes(type) || TYPES[type])) continue;
    const css = typeof name === 'string' ? name : undefined;
    // The four letters at the end of an ID say nothing.
    const words = `${title} ${node.id.replace(/^TOK-|-[a-z2-7]{4}$/g, '')}`;
    add({ name: css, words, type, raw: rawOf(node) ?? values ?? null }, `${node.id}${css ? ` (${css})` : ''}`, true);
  }
  for (const { name, value } of variables) {
    add({ name, words: '', raw: value.startsWith('{"') ? readJson(value) : value }, name, false);
  }
  for (const [kind, one] of Object.entries(kinds)) {
    // A single size in the code can be that of one place. Two are a scale.
    one.isKnown = one.inNodes > 0 || one.isOpen || one.values.size >= (kind === 'size' ? 2 : 1);
  }
  return { rem, names: new Set(all.map(({ name }) => name)), ...kinds };
}

module.exports = { KINDS, collectTypeTokens, kindsByWords };
