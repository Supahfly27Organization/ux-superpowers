'use strict';

const { listFiles, scanTokens } = require('./existing-tokens.cjs');
const { isIconClass } = require('./style-source.cjs');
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
/** The typefaces that Tailwind has without a theme, and the first one of each. */
const TAILWIND_FONT = { 'font-sans': ['family', 'ui-sans-serif'], 'font-serif': ['family', 'ui-serif'], 'font-mono': ['code', 'ui-monospace'] };
const TAILWIND_CONFIG = /(?:^|\/)tailwind[\w.-]*\.config\.[cm]?[jt]s$|(?:^|\/)tailwind\.[\w.-]+\.[cm]?[jt]s$/;
/** A phone zooms in on a field with smaller text than 16 pixels, so fields often have a size of their own. */
const FIELD_PLACE = /\b(?:input|select|textarea)\b/i;
const FIELD_PIXELS = 16;

/** The size of the root element says how long 1rem is, and 1rem on the page itself is the size that the person has chosen in the browser. */
const isGroundSize = ({ kind, key }, inside, rem) => kind === 'size' && inside.length > 0
  && (/^(?::root|html)$/i.test(inside.at(-1)) || (/^(?:(?:html|body|:root)[\s,]*)+$/i.test(inside.at(-1)) && [`${rem}px`, '1rem'].includes(key)));

/** The last element in each selector of a rule: what the rule is about. In a nested rule, "&" is the one above. */
function subjectsOf(inside) {
  const rules = inside.filter((place) => !place.startsWith('@'));
  let subjects = [''];
  const inAbove = (one) => (/^[&:]/.test(one) ? subjects.map((above) => above + one.replace(/^&/, '')) : [one]);
  for (const rule of rules) {
    subjects = rule.replace(/\((?:[^()]|\([^()]*\))*\)/g, '').split(',').flatMap((one) => {
      const parts = one.trim().split(/([\s>+~]+)/);
      // A span in an icon is the icon. Alone in a nested rule it is in the one above.
      if (/^(?:span|\*)$/.test(parts.at(-1)) && !/[+~]/.test(parts.at(-2) ?? '')) return inAbove(parts.at(-3) || '&');
      return inAbove(parts.at(-1));
    }).slice(0, 50);
  }
  return subjects;
}

/** Signs in a text font, and what is drawn before or after an element. */
const isIconPlace = (inside) => subjectsOf(inside).every((one) => /::?(?:before|after)\b|^(?:svg|i)(?![\w-])/i.test(one)
  || (one.match(/[.#][\w-]+/g) ?? []).some((name) => isIconClass(name.slice(1))));

const nameOf = (kind, isMany) => NAMES[kind === 'code' ? 'family' : kind][isMany ? 1 : 0];
const listOf = (texts, limit = 6) => `${texts.slice(0, limit).map((text) => cleanText(text, 60)).join(', ')}${texts.length > limit ? ` and ${texts.length - limit} more` : ''}`;
const unique = (list) => [...new Set(list)];

/** Everything that a file says about type and corners, as [{kind, key, text, isRough, line, isShown, isClass}]. */
function itemsOf({ styles, lineOf }, rem) {
  const shown = styles.filter(({ place, name }) => name && ['style', 'unsure'].includes(place));
  // Beside an icon font, a size is that of the icon.
  const iconBlocks = new Set(shown.filter(({ name, inside, value, whole = value }) => inside && /^font(?:-family)?$/.test(name) && ICON_FONT.test(whole)).map(({ inside }) => inside));
  return shown.flatMap(({ at, name, value, whole = value, place, inside = [], isClass = false, isIcon = false }) => {
    if (iconBlocks.has(inside) || (isClass && Object.hasOwn(TAILWIND_FONT, value))) return [];
    // A variable of the component itself.
    const found = name.startsWith('--') ? kindsByWords({ name, words: '' }).flatMap((kind) => readKind(kind, whole, rem)) : readType(name, whole, rem).filter((one) => !isGroundSize(one, inside, rem));
    // In data and in the properties of components, a word such as "small" or "heading" is a name of its own.
    if (!found.length || (place === 'unsure' && /^\s*[a-z][a-z-]*\s*$/.test(whole))) return [];
    const isInIcon = isIcon || (inside.length > 0 && isIconPlace(inside));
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

/** Names that the code can use in every file, unlike a variable that holds only in one place. */
const isForAll = (label) => /^(?:[$@]|text-)/.test(label);
const isThemeSize = ({ isClass, value }) => isClass && Object.hasOwn(TAILWIND, value);
/** What a size of Tailwind is, as a key of type-values.cjs. */
const keyOf = (name, rem) => readKind('size', `${TAILWIND[name]}rem`, rem)[0].key;

/** Sorts what a file says about one kind: what has a name, also only in another place, what is certainly foreign, and what may be. */
function sortItems(items, tokens, isStrict) {
  const [named, elsewhere, foreign, unsure] = [new Map(), new Map(), new Map(), []];
  for (const item of items) {
    const { kind, key, text, isRough, isShown, line } = item;
    const { values, elsewhere: others, inNodes, isOpen, isSure } = tokens[kind];
    const token = values.get(key);
    if (token) {
      if (isShown && STRICT.includes(kind) && !named.has(key)) named.set(key, { line, text, label: token.label ?? 'a part of a token' });
      continue;
    }
    // Without the length of 1rem, 14px and 0.875rem can be the same.
    const isComparable = tokens.rem !== null || !STRICT.includes(kind) || kind !== 'size' || [...values.keys()].every((other) => /rem$/.test(other) === /rem$/.test(key));
    if (isStrict && isSure && isShown && !isRough && !isOpen && isComparable && STRICT.includes(kind)) {
      // Where nodes say what there is, the size of one button is none for the page.
      if (!inNodes && others.has(key)) elsewhere.set(key, { line: elsewhere.get(key)?.line ?? line, text, label: others.get(key) });
      else if (!foreign.has(key)) foreign.set(key, { item, lines: new Set() });
      foreign.get(key)?.lines.add(line);
    } else unsure.push(item);
  }
  return { named: [...named.values()], elsewhere: [...elsewhere.values()], foreign: [...foreign.values()], unsure };
}

/** What to do with values that only a variable of another place has, or a name of Sass or of the configuration of Tailwind. */
function elsewhereProblems(elsewhere, name) {
  const tell = (found, where, advice) => (found.length
    ? [{ line: found[0].line, message: `has ${nameOf(name, true)} that ${where}: ${listOf(found.map(({ text, label }) => `${text} is ${label}`))}. ${advice}` }] : []);
  return [
    ...tell(elsewhere.filter(({ label }) => isForAll(label)), 'have a name in Sass, Less or the configuration of Tailwind', 'Use that name where this file can, or make it a token'),
    ...tell(elsewhere.filter(({ label }) => !isForAll(label)), 'only a variable of another place has', 'If the whole page needs it, make it a token'),
  ];
}

/** The problems of one file. Its values of a kind that has no token go to `missing`. */
function checkFile({ id, file, styles, lineOf }, tokens, { isStrict, missing }) {
  const problem = (severity, line, message) => ({ id, file, line, message, severity });
  const all = itemsOf({ styles, lineOf }, tokens.rem);
  const items = all.filter((item) => {
    if (tokens[item.kind].isKnown) return true;
    if (item.isShown && !item.isRough) missing.push(item);
    return false;
  });
  const problems = Object.keys(NAMES).flatMap((name) => {
    const own = items.filter(({ kind }) => kind === name || (name === 'family' && kind === 'code'));
    const { named, elsewhere, foreign, unsure } = sortItems(own, tokens, isStrict);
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
      ...elsewhereProblems(elsewhere, name).map(({ line, message }) => problem('note', line, message)),
      ...(texts.length ? [problem('note', unsure[0].line, `has ${nameOf(name, true)} that no token has: ${listOf(texts)}. ${advice}`)] : []),
    ];
  });
  return [...problems, ...tailwindProblems(styles, tokens, (at, message) => problem('note', lineOf(at), message))];
}

/** Whether the theme took the sizes of Tailwind away. */
const isCleared = ({ names }) => ['--text-*', '--*'].some((name) => names.has(name));

/** The classes with a name of Tailwind that the project does not have itself. */
function tailwindProblems(styles, tokens, note) {
  if (isCleared(tokens)) return clearedProblems(styles, tokens.names, note);
  // Without nodes, what Tailwind has is what the project has.
  const foreign = styles.filter(({ isClass, value }) => {
    if (!isClass || tokens.names.has(`--${value}`)) return false;
    if (Object.hasOwn(TAILWIND, value)) return tokens.size.inNodes > 0 && !tokens.size.values.has(keyOf(value, tokens.rem));
    const [kind, first] = TAILWIND_FONT[value] ?? [];
    return Boolean(kind) && tokens.family.inNodes + tokens.code.inNodes > 0 && !tokens[kind].values.has(first);
  });
  if (!foreign.length) return [];
  const list = listOf(unique(foreign.map(({ value }) => (Object.hasOwn(TAILWIND, value) && tokens.rem ? `${value} (${keyOf(value, tokens.rem)})` : value))));
  return [note(foreign[0].at, `uses ${list}: Tailwind brings that, and no token has it. Use the name of a token`)];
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

/** Comments, and the texts that can hold the sign of one. */
const COMMENT_OR_TEXT = /\/\*[^]*?(?:\*\/|$)|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g;

/** The text sizes with a name of their own in a configuration of Tailwind, as [[name, size]]. */
function sizesInConfig(source) {
  const text = source.replace(COMMENT_OR_TEXT, (part) => (part.startsWith('/') ? ' ' : part));
  const start = text.search(/\bfontSize\b\s*:\s*\{/);
  if (start < 0) return [];
  let depth = 0;
  const end = [...text.slice(start).matchAll(/[{}]/g)].find(({ 0: sign }) => { depth += sign === '{' ? 1 : -1; return !depth; })?.index ?? 0;
  return [...text.slice(start, start + end).matchAll(/["']?(?<![\w-])([\w-]{1,60})["']?\s*:\s*\[?\s*["']([\d.]+(?:px|r?em))["']/g)].map(([, name, size]) => [name, size])
    .filter(([name]) => !['lineHeight', 'letterSpacing'].includes(name));
}

/**
 * Adds what Tailwind says without variables: the names in a configuration in JavaScript, and its own sizes where no node says what there is
 * instead.
 */
function addTailwind(tokens, { hasTheme, configs }) {
  for (const name of [...Object.keys(TAILWIND), ...Object.keys(TAILWIND_FONT)]) {
    const key = name.slice(name.indexOf('-') + 1);
    const field = name.startsWith('text-') ? 'fontSize' : 'fontFamily';
    if (configs.some(({ text }) => text.includes(field) && new RegExp(`(?<![\\w-])["']?${key}["']?\\s*:`).test(text.slice(text.indexOf(field))))) tokens.names.add(`--${name}`);
  }
  for (const { file, text } of configs) {
    for (const [name, size] of sizesInConfig(text)) {
      const [{ key } = {}] = readKind('size', size, tokens.rem);
      if (key && !isForAll(tokens.size.elsewhere.get(key) ?? '')) tokens.size.elsewhere.set(key, `text-${name} in ${file}`);
    }
  }
  if (!hasTheme || tokens.size.inNodes || isCleared(tokens)) return;
  for (const name of Object.keys(TAILWIND)) {
    const key = keyOf(name, tokens.rem);
    if (!tokens.names.has(`--${name}`) && !tokens.size.values.has(key)) tokens.size.values.set(key, { label: name, text: `${TAILWIND[name]}rem` });
  }
}

/**
 * The problems with type and corners in the files of components: a text size or a typeface that is certainly shown and that no token has is
 * an error. Without a token of that kind it is one note for the whole project. `inCode` are the files that hold no tokens themselves.
 */
function typeProblems(files, inCode, { root, nodes, isStrict, readText, listFiles: list = () => listFiles(root) }) {
  if (!inCode.some((file) => file.styles.some(({ isClass }) => isClass) || itemsOf(file).length)) return [];
  const prototypes = [...nodes.values()].filter(({ kind }) => kind === 'PROTO').flatMap(({ data }) => data.files ?? []);
  const all = list();
  const { tokens: variables, rootSizes, uses, onPage, inSass } = scanTokens(root, { except: prototypes, files: all });
  const styles = files.flatMap((file) => file.styles);
  // Variables of Sass and Less stand only in the files that a component lists.
  const own = styles.filter(({ name, place }) => name && ['definition', 'variable'].includes(place)).map(({ name, value, whole = value }) => ({ name, value: whole.trim() }));
  // What a theme or a wide window changes is a value of the same token. A variable that only one element has is no token, but it has a value.
  const isTheme = ({ where }) => where?.startsWith('@theme') ?? false;
  // ":root, [data-theme=light]" is the page too.
  const isOfPage = ({ where }) => !where || (!where.includes('@') && where.split(',').some((part) => /^\s*(?::root|html|body)\s*$/.test(part)));
  const inPage = variables.filter(({ name }) => onPage.has(name));
  // Where every theme says the same, the name of one of them would only mislead.
  const valuesOf = Map.groupBy(inPage, ({ name }) => name);
  const isSame = ({ name, value }) => valuesOf.get(name).length > 1 && valuesOf.get(name).every((one) => one.value === value);
  const known = inPage.map((one) => ({ name: one.name, value: one.value, isTheme: isTheme(one), where: isTheme(one) || isOfPage(one) || isSame(one) ? null : one.where }));
  // The first name of a value counts. One of Sass can stand anywhere, and that of a card only there.
  const elsewhere = [...inSass.map(({ name, value, file }) => ({ name, value, where: file })), ...variables.filter(({ name }) => !onPage.has(name))];
  const tokens = collectTypeTokens({ nodes, variables: [...known, ...own], elsewhere, styles: [...styles, ...uses], rootSizes });
  addTailwind(tokens, { hasTheme: known.some((one) => one.isTheme) || styles.some(({ isClass }) => isClass), configs: all.filter(({ file }) => TAILWIND_CONFIG.test(file)).map(({ file }) => ({ file, text: readText(file) ?? '' })) });
  const missing = [];
  const problems = inCode.flatMap((file) => checkFile(file, tokens, { isStrict, missing }));
  return [...problems, ...(isStrict ? missingProblem(missing) : [])];
}

module.exports = { typeProblems };
