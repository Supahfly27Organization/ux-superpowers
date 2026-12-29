'use strict';

const { scanTokens } = require('./existing-tokens.cjs');
const { cleanText } = require('./text.cjs');
const { KINDS, collectTypeTokens, kindsByWords } = require('./type-tokens.cjs');
const { ICON_FONT, firstFamily, readKind, readType } = require('./type-values.cjs');

// Compares the type and the corners in the code of components with the tokens. scripts/lib/lint/components.cjs reports the result.

/** The kinds as people call them, in the order of the messages. */
const NAMES = { size: ['text size', 'text sizes'], family: ['typeface', 'typefaces'], weight: ['weight', 'weights'], height: ['line height', 'line heights'], corner: ['corner', 'corners'] };
/** What makes a page look foreign at once. The others are only notes. */
const STRICT = ['size', 'family', 'code'];
/** The kinds that are worth a token in every project. */
const WANTED = ['size', 'family', 'corner'];
/** The text sizes that Tailwind has without a theme, in rem. */
const TAILWIND = { 'text-xs': 0.75, 'text-sm': 0.875, 'text-base': 1, 'text-lg': 1.125, 'text-xl': 1.25, 'text-2xl': 1.5, 'text-3xl': 1.875, 'text-4xl': 2.25,
  'text-5xl': 3, 'text-6xl': 3.75, 'text-7xl': 4.5, 'text-8xl': 6, 'text-9xl': 8 };
/** Signs in a text font, and what is drawn before or after an element. */
const ICON_PLACE = /icon|emoji|glyph|(?:^|[^\w-])fa[-.]|::?(?:before|after)\b|(?:^|[\s>+~])(?:svg|i)(?:$|[\s.:>])/i;
/** A phone zooms in on a field with smaller text than 16 pixels, so fields often have a size of their own. */
const FIELD_PLACE = /\b(?:input|select|textarea)\b/i;
const FIELD_PIXELS = 16;

/** The size of the root element says how long 1rem is, and 1rem on the page itself is the size that the person has chosen in the browser. */
const isGroundSize = ({ kind, key }, inside, rem) => kind === 'size' && inside.length > 0
  && (/^(?::root|html)$/i.test(inside.at(-1)) || (/^(?:(?:html|body|:root)[\s,]*)+$/i.test(inside.at(-1)) && [`${rem}px`, '1rem'].includes(key)));

const nameOf = (kind, isMany) => NAMES[kind === 'code' ? 'family' : kind][isMany ? 1 : 0];
const listOf = (texts, limit = 6) => `${texts.slice(0, limit).map((text) => cleanText(text, 60)).join(', ')}${texts.length > limit ? ` and ${texts.length - limit} more` : ''}`;
const unique = (list) => [...new Set(list)];

/** Everything that a file says about type and corners, as [{kind, key, text, isRough, line, isShown, isClass}]. */
function itemsOf({ styles, lineOf }, rem) {
  const shown = styles.filter(({ place, name }) => name && ['style', 'unsure'].includes(place));
  // Beside an icon font, a size is that of the icon.
  const iconBlocks = new Set(shown.filter(({ name, inside, value, whole = value }) => inside && /^font(?:-family)?$/.test(name) && ICON_FONT.test(whole)).map(({ inside }) => inside));
  return shown.flatMap(({ at, name, value, whole = value, place, inside = [], isClass = false, isIcon = false }) => {
    if (iconBlocks.has(inside)) return [];
    // A variable of the component itself.
    const found = name.startsWith('--') ? kindsByWords({ name, words: '' }).flatMap((kind) => readKind(kind, whole, rem)) : readType(name, whole, rem).filter((one) => !isGroundSize(one, inside, rem));
    // In data and in the properties of components, a word such as "small" or "heading" is a name of its own.
    if (!found.length || (place === 'unsure' && /^\s*[a-z][a-z-]*\s*$/.test(whole))) return [];
    const isInIcon = isIcon || inside.some((one) => ICON_PLACE.test(one));
    return found.map((one) => ({
      ...one,
      isClass,
      line: lineOf(at + Math.max(0, value.search(/\S/))),
      isShown: place === 'style' && !name.startsWith('--') && !(isInIcon && one.kind !== 'family')
        && !(one.kind === 'size' && Number.parseFloat(one.key) >= FIELD_PIXELS && FIELD_PLACE.test(inside.at(-1) ?? '')),
    }));
  });
}

/** The token with the nearest size as advice, or those for the typeface. */
function explainChoice({ kind, key }, { values }) {
  const known = [...values].filter(([, { label }]) => label);
  if (kind !== 'size') return known.length ? `The tokens have ${listOf(known.map(([, { label, text }]) => `${firstFamily(text)} in ${label}`), 2)}` : '';
  const [nearest] = known.filter(([other]) => /^[\d.]+px$/.test(other))
    .sort(([a], [b]) => Math.abs(Number.parseFloat(a) - Number.parseFloat(key)) - Math.abs(Number.parseFloat(b) - Number.parseFloat(key)));
  return nearest ? `The nearest is ${cleanText(nearest[1].label, 100)} with ${cleanText(nearest[1].text, 60)}` : '';
}

const isThemeSize = ({ isClass, value }) => isClass && Object.hasOwn(TAILWIND, value);
/** The class of Tailwind that has this size, or undefined. */
const classWith = (key, rem) => Object.keys(TAILWIND).find((name) => rem && `${Math.round(TAILWIND[name] * rem * 100) / 100}px` === key);

/** Sorts what a file says about one kind: what has a name, what is certainly foreign, and what may be. */
function sortItems(items, tokens, { isStrict, isCleared }) {
  const [named, foreign, unsure] = [new Map(), new Map(), []];
  for (const item of items) {
    const { kind, key, text, isRough, isShown, isClass, line } = item;
    const { values, isOpen } = tokens[kind];
    const token = values.get(key);
    const ready = !token && kind === 'size' && isClass && !isCleared ? classWith(key, tokens.rem) : null;
    if (token || ready) {
      if (isShown && STRICT.includes(kind) && !named.has(key)) named.set(key, { line, text, label: token ? token.label ?? 'a part of a token' : ready });
      continue;
    }
    // Without the length of 1rem, 14px and 0.875rem can be the same.
    const isComparable = tokens.rem !== null || !STRICT.includes(kind) || kind !== 'size' || [...values.keys()].every((other) => /rem$/.test(other) === /rem$/.test(key));
    if (isStrict && isShown && !isRough && !isOpen && isComparable && STRICT.includes(kind)) {
      if (!foreign.has(key)) foreign.set(key, { item, lines: new Set() });
      foreign.get(key).lines.add(line);
    } else unsure.push(item);
  }
  return { named: [...named.values()], foreign: [...foreign.values()], unsure };
}

/** The problems of one file. Its values of a kind that has no token go to `missing`. */
function checkFile({ id, file, styles, lineOf }, tokens, { isStrict, missing }) {
  const isCleared = ['--text-*', '--*'].some((name) => tokens.names.has(name));
  const problem = (severity, line, message) => ({ id, file, line, message, severity });
  const all = itemsOf({ styles, lineOf }, tokens.rem);
  const items = all.filter((item) => {
    if (tokens[item.kind].isKnown) return true;
    if (item.isShown && !item.isRough) missing.push(item);
    return false;
  });
  const problems = Object.keys(NAMES).flatMap((name) => {
    const own = items.filter(({ kind }) => kind === name || (name === 'family' && kind === 'code'));
    const { named, foreign, unsure } = sortItems(own, tokens, { isStrict, isCleared });
    const texts = unique(unsure.map(({ text }) => text));
    const advice = STRICT.includes(name) ? 'If people see it as a part of the page, use the name of a token' : 'Use a token where one fits';
    return [
      ...foreign.map(({ item, lines: [line, ...others] }) => {
        const also = others.length ? `, also in ${others.length === 1 ? 'line' : 'lines'} ${listOf(others.map(String), 4)}` : '';
        const choice = explainChoice(item, tokens[item.kind]);
        return problem('error', line, `has the ${nameOf(name)} ${cleanText(item.text, 60)}${also}, which no token has. ${choice ? `${choice}. ` : ''}`
          + 'Use the name of a token. If none fits, a person decides on a new one');
      }),
      ...(named.length ? [problem('note', named[0].line, `writes ${nameOf(name, true)} that have a name: ${listOf(named.map(({ text, label }) => `${text} is ${label}`))}. Use the name`)] : []),
      ...(texts.length ? [problem('note', unsure[0].line, `has ${nameOf(name, true)} that no token has: ${listOf(texts)}. ${advice}`)] : []),
    ];
  });
  return [...problems, ...(isCleared ? clearedProblems(styles, tokens.names, (at, message) => problem('note', lineOf(at), message)) : [])];
}

/** Classes such as "text-sm" that do nothing, because the theme cleared the sizes of Tailwind and has none with this name. */
function clearedProblems(styles, names, note) {
  const lost = styles.filter((style) => isThemeSize(style) && !names.has(`--${style.value}`));
  if (!lost.length) return [];
  return [note(lost[0].at, `uses ${listOf(unique(lost.map(({ value }) => value)))}, and the theme cleared the text sizes of Tailwind without a new one of this name: `
    + 'the class does nothing. Use a size that the theme has')];
}

/** One note about all values of the kinds for which the project has no token. */
function missingProblem(missing) {
  const parts = WANTED.flatMap((name) => {
    const texts = unique(missing.filter(({ kind }) => kind === name || (name === 'family' && kind === 'code')).map(({ text }) => text));
    return texts.length ? [`${nameOf(name, true)} (${listOf(texts)})`] : [];
  });
  if (!parts.length) return [];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  return [{
    id: null, file: null, severity: 'note',
    message: `the components write ${list} themselves, and the project has no token of that kind. Write down what the code has as TOK nodes, `
      + 'as the skill design-system describes. Only then can a new part look like the first one',
  }];
}

/**
 * The problems with type and corners in the files of components: a text size or a typeface that is certainly shown and that no token has is
 * an error. Without a token of that kind it is one note for the whole project. `inCode` are the files that hold no tokens themselves.
 */
function typeProblems(files, inCode, { root, nodes, isStrict }) {
  if (!inCode.some((file) => file.styles.some(isThemeSize) || itemsOf(file).length)) return [];
  const prototypes = [...nodes.values()].filter(({ kind }) => kind === 'PROTO').flatMap(({ data }) => data.files ?? []);
  const { tokens: variables, rootSizes } = scanTokens(root, { except: prototypes });
  const styles = files.flatMap((file) => file.styles);
  // Variables of Sass and Less stand only in the files that a component lists.
  const own = styles.filter(({ name, place }) => name && ['definition', 'variable'].includes(place)).map(({ name, value, whole = value }) => ({ name, value: whole.trim() }));
  const wholePage = variables.filter(({ where }) => where === null || where.startsWith('@theme'));
  const tokens = collectTypeTokens({ nodes, variables: [...wholePage, ...own], styles, rootSizes });
  const missing = [];
  const problems = inCode.flatMap((file) => checkFile(file, tokens, { isStrict, missing }));
  return [...problems, ...(isStrict ? missingProblem(missing) : [])];
}

module.exports = { typeProblems };
