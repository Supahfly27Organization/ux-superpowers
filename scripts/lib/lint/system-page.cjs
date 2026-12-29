'use strict';

const { featureSlugs } = require('../artifacts.cjs');
const { findColors, parseColor } = require('../color.cjs');
const { declarationsOf } = require('../css.cjs');
const { decodeEntities, readMarkup } = require('../html.cjs');
const { POLICY, hasPolicy, pageLoads, withoutSigns } = require('../page-loads.cjs');
const { findStyles } = require('../style-source.cjs');
const { EMPTY_PLACE, KEEP_ADVICE, cssValue, findPlace, isCurrent, themeOf, variableOf } = require('../system-page.cjs');
const { cleanText, lineFinder } = require('../text.cjs');
const { knownColors } = require('../token-values.cjs');
const { typeProblems } = require('../type-problems.cjs');
const { colorProblems, spacingProblem, spacingValues } = require('./components.cjs');

const PAGE = 'docs/ux-superpowers/project/system.html';
const PAGE_ID = 'DOC-system-root';
const RENDER = 'Run ux render project';
/** The fields of a component whose values the page shows, with the last word of the attribute that says so. */
const SHOWN = { variants: 'variant', states: 'state', widths: 'width' };
/** People see these also without a text in them. Others count once they have a text or an `aria-label`. */
const VISIBLE = ['img', 'svg', 'input', 'select', 'textarea', 'progress', 'meter', 'hr', 'video', 'audio', 'canvas'];

const keyOf = (text) => text.trim().replace(/\s+/g, ' ').toLowerCase();
const isText = (one) => typeof one === 'string' && one.trim() !== '';
const textsIn = (value) => [value].flat().filter(isText);
const quoteAll = (list) => list.map((one) => `"${cleanText(one, 60)}"`).join(', ');

/** True when the look was made for this product. A system that was collected from existing code can be larger than what anybody drew. */
function isNewProduct({ root, readText }) {
  return featureSlugs(root).some((slug) => {
    try {
      const { changeType } = JSON.parse(readText(`docs/ux-superpowers/features/${slug}/feature.json`));
      return changeType === 'greenfield' || !changeType;
    } catch {
      return true; // Nobody knows what it is, so the strict rules hold.
    }
  });
}

// ---- What the page shows

/** Every element with id="CMP-..." as {id, line, text, isElsewhere, shown}. `shown` has a Map for each attribute. */
function readEntries(html) {
  const entries = [];
  let [entry, hidden] = [null, 0];
  /** The entry and the examples in it that are open, as {name, depth, shows}. `depth` counts the elements with the same name inside. */
  let open = [];
  /** Something that people see belongs to every example around it. */
  const show = () => {
    for (const [field, value] of open.flatMap(({ shows }) => shows)) entry.shown[field].set(keyOf(value), value);
  };
  for (const part of readMarkup(html)) {
    if (part.name === 'template') hidden += part.type === 'start' ? 1 : -1;
    if (hidden > 0 || part.name === 'template') continue;
    if (part.type === 'start') {
      const { name, attributes, line } = part;
      const id = attributes.get('id') ?? '';
      if (id.startsWith('CMP-')) {
        entry = { id, name, line, text: '', isElsewhere: false, shown: Object.fromEntries(Object.values(SHOWN).map((one) => [one, new Map()])) };
        entries.push(entry);
        open = [{ name, depth: 0, shows: [] }];
      } else for (const one of open) if (one.name === name) one.depth += 1;
      if (!entry) continue;
      entry.text += ` ${[...attributes.values()].join(' ')}`;
      if (name === 'a' && attributes.get('data-shown-in') && attributes.get('href')) entry.isElsewhere = true;
      const shows = Object.values(SHOWN).filter((one) => attributes.get(`data-show-${one}`))
        .map((one) => [one, decodeEntities(attributes.get(`data-show-${one}`))]);
      if (shows.length) open.push({ name, depth: 0, shows });
      if ((VISIBLE.includes(name) && attributes.get('type') !== 'hidden') || attributes.get('aria-label')?.trim()) show();
    } else if (part.type === 'end') {
      open = open.filter((one) => {
        one.depth -= one.name === part.name ? 1 : 0;
        return one.depth >= 0;
      });
      // An end tag can be missing. The examples end with their entry at the latest.
      if (!open.length || open[0].shows.length) [entry, open] = [null, []];
    } else if (part.type === 'text' && entry) {
      if (part.text.trim()) show();
      entry.text += part.text;
    }
  }
  return entries.map((one) => ({ ...one, text: decodeEntities(one.text) }));
}

/** What the page and the component say differently, or null. */
function compare({ id, data }, entry) {
  const fields = Object.entries(SHOWN).map(([field, name]) => ({ name, wanted: textsIn(data[field]), shown: entry.shown[name] }));
  // One that has no states is shown as it always is.
  const isPlain = ({ name, wanted }, key) => name === 'state' && !wanted.length && key === 'default';
  const isEmpty = !(entry.isElsewhere && data.exists) && fields.every(({ wanted, shown }) => !wanted.length && !shown.size);
  const lacks = entry.isElsewhere && data.exists ? [] : fields.flatMap(({ name, wanted, shown }) => {
    const missing = wanted.filter((one) => !shown.has(keyOf(one)));
    return missing.length ? [`${name} ${quoteAll(missing)}`] : [];
  });
  const odd = fields.flatMap(({ name, wanted, shown }) => {
    const others = [...shown].filter(([key]) => !wanted.some((one) => keyOf(one) === key) && !isPlain({ name, wanted }, key)).map(([, one]) => one);
    return others.length ? [`${name} ${quoteAll(others)}`] : [];
  });
  const files = textsIn(data.exists).filter((file) => !entry.text.includes(file));
  const parts = [
    ...(isEmpty ? ['has no example: add one with what people see in it, in <div data-show-state="default">'] : []),
    ...(lacks.length ? [`does not show the ${lacks.join(', the ')}: add an example with something in it, and with the attribute data-show-variant, data-show-state or data-show-width. Give empty boxes, `
      + 'such as those of a loading list, an aria-label'] : []),
    ...(odd.length ? [`shows the ${odd.join(', the ')}, which ${id} does not have in components.json: add it there, or take it out here`] : []),
    ...(files.length ? [`does not say that the code has this component: name ${files.map((file) => cleanText(file, 100)).join(', ')}`] : []),
  ];
  return parts.length ? parts.join('. It ') : null;
}

/** The fields of a component that are in another form, so that nobody can compare them with the page. */
const oddFields = ({ data }) => Object.keys(SHOWN).filter((field) => data[field] !== undefined && !(Array.isArray(data[field]) && data[field].every(isText)));

function componentProblems(components, entries, severity) {
  const byId = Map.groupBy(entries, ({ id }) => id);
  const problem = (id, line, message) => ({ id, file: PAGE, line, message, severity });
  return [
    ...components.filter((node) => oddFields(node).length).map((node) => ({
      id: node.id, file: node.file, severity,
      message: `has ${oddFields(node).map((field) => `"${field}"`).join(' and ')} in another form: write a list of texts, such as ["default", "focus"]`,
    })),
    ...components.flatMap((node) => {
      const [entry, second] = byId.get(node.id) ?? [];
      if (!entry) return [problem(node.id, null, `has no entry on the page: add <section id="${node.id}"> with its style and an example of each variant and state`)];
      if (second) return [problem(node.id, second.line, 'has two entries on the page: keep one')];
      const message = compare(node, entry);
      return message ? [problem(node.id, entry.line, message)] : [];
    }),
    ...[...byId].filter(([id]) => !components.some((node) => node.id === id))
      .map(([id, [{ line }]]) => problem(cleanText(id, 80), line, 'has an entry, but components.json has no component with this ID: add the CMP node there, or take the entry out')),
  ];
}

// ---- What the page is made of

/** What the page would load or run. Only the page itself is signed. */
const loadProblems = (html, error) => [
  ...(hasPolicy(html) ? [] : [error(null, `does not forbid the browser to load something. Put this line first into its head, directly after <meta charset="utf-8">: ${POLICY}`)]),
  ...pageLoads(html).map(({ line, what }) => error(line, `has ${what}. The signature covers only this file, so it loads nothing and runs nothing: `
    + 'put what people see into the page as HTML, CSS or a data: address')),
];

/**
 * The tags of the page as a browser reads them, in one plain form and in the same lines: every attribute in double quotes, without entities, and no
 * comments and texts. The tools that search for styles know only that form.
 */
function toPlainTags(html) {
  let [text, line] = ['', 1];
  const add = (more) => {
    text += more;
    line += more.split('\n').length - 1;
  };
  for (const part of readMarkup(html)) {
    if (part.type === 'raw' && part.name === 'style') add(withoutSigns(part.text).replace(/<!--|-->/g, (sign) => ' '.repeat(sign.length)));
    else if (part.type === 'end') add(`</${part.name}>`);
    else if (part.type === 'start') {
      add('\n'.repeat(Math.max(0, part.line - line)));
      const attributes = [...part.attributes].filter(([name]) => /^[\w:.@-]+$/.test(name)).map(([name, written]) => {
        const value = decodeEntities(written).replace(/[<>]/g, ' ');
        return ` ${name}="${(value.includes('"') ? value.replaceAll("'", ' ') : value).replaceAll('"', "'")}"`;
      });
      add(`<${part.name}${attributes.join('')}>`);
    }
  }
  return text;
}

/** A selector that reaches into the list of tokens, whose classes start with "ux-" and whose rows have the IDs of tokens. */
const LIST_SELECTOR = /(?<![\w-])ux\b|(?<![\w-])TOK\b|\[\s*id\b(?!\s*[~|^$*]?=\s*["']?CMP-)/i;
/** A comment or a text in quotes. */
const SILENT = /\/\*[^]*?(?:\*\/|$)|"(?:[^"\\\n]|\\[^])*"?|'(?:[^'\\\n]|\\[^])*'?/g;

/** The lines of the CSS on the page that have an escape. */
function* escapeLines(html) {
  let line = 1;
  for (const part of readMarkup(html)) {
    if (part.type === 'start') ({ line } = part);
    const isStyle = part.type === 'raw' && part.name === 'style';
    const css = isStyle ? part.text : decodeEntities(part.attributes?.get('style') ?? '');
    const lines = withoutSigns(css).replace(SILENT, (text) => text.replace(/[^\n]/g, ' ')).split('\n');
    for (const [i, text] of lines.entries()) if (text.includes('\\')) yield line + (isStyle ? i : 0);
  }
}

/** CSS that changes the list of tokens, or that says something else than it seems to say. */
function trickProblems(html, tags, error) {
  const rules = new Map();
  for (const { inside, line } of declarationsOf(PAGE, tags)) {
    const selector = inside.find((one) => !one.startsWith('@') && LIST_SELECTOR.test(one));
    if (selector && !rules.has(selector)) rules.set(selector, line);
  }
  return [
    ...[...rules].map(([selector, line]) => error(line, `has a style for the list of tokens: ${cleanText(selector, 80)}. The list shows what tokens.json says, so take the style out`)),
    ...[...escapeLines(html)].map((line) => error(line, 'has a backslash in its CSS outside of a text in quotes: write the letter itself, or give the class another name')),
  ];
}

/** Variables that say something else than tokens.json. */
function variableProblems(tags, tokens, error) {
  const declarations = [...declarationsOf(PAGE, tags)];
  const names = new Set(tokens.map(variableOf));
  // @property also gives a variable a value.
  const own = declarations.map(({ name, inside, ...rest }) => ({ ...rest, name: /^@property\s+(--\S+)/i.exec(inside.at(-1))?.[1] ?? name }))
    .filter(({ name }) => name.startsWith('--'));
  const known = new Set([...names, ...own.map(({ name }) => name)]);
  const lost = new Map();
  for (const { value, line } of declarations) {
    for (const [, name] of value.matchAll(/var\(\s*(--[^\s,()]+)/gi)) if (!known.has(name) && !lost.has(name)) lost.set(name, line);
  }
  return [
    ...own.filter(({ name }) => names.has(name)).map(({ name, line }) => error(line, `gives ${name} a value of its own. Only tokens.json does that`)),
    ...own.filter(({ name, value }) => !names.has(name) && (findColors(value, { names: parseColor(value) !== null }).length || /(?<![\w.-])\d*\.?\d+(?:px|rem)\b/.test(value)))
      .map(({ name, value, line }) => error(line, `sets ${name} to ${cleanText(value, 60)}: name a token there`)),
    ...[...lost].map(([name, line]) => error(line, `uses ${name}, and no token has this name: use one of tokens.json, or add it there`)),
  ];
}

/** Colors, type, corners and distances that stand on the page themselves. The same rules hold for the code of components. */
function styleProblems(tags, tokens, severity, context) {
  const file = { id: PAGE_ID, file: PAGE, text: tags, styles: findStyles(PAGE, tags, { isShown: true }), lineOf: lineFinder(tags) };
  const allowed = spacingValues(tokens, []);
  return [
    ...colorProblems(file, { isStrict: true, known: knownColors(context.nodes) }),
    ...typeProblems([file], [file], { ...context, isStrict: true }),
    ...(allowed.size ? spacingProblem(file, allowed).map((problem) => ({ ...problem, severity })) : []),
  ];
}

/** Tokens that the page cannot show as they are. */
function tokenProblems(tokens, nodes, severity) {
  const problem = ({ id, file }, message) => ({ id, file, message, severity });
  const named = Map.groupBy(tokens, (node) => `${variableOf(node)} ${themeOf(node)}`);
  return [
    ...tokens.filter((node) => cssValue(node, nodes) === null).map((node) => problem(node, 'has a value that the page cannot show: write it as it stands in CSS')),
    ...[...named.values()].flatMap(([first, ...others]) => others.map((node) => problem(node,
      `has the name ${variableOf(node)}, like ${first.id}, so the page shows only that one: ${themeOf(node) ? `both are for the theme "${themeOf(node)}", keep one`
        : 'say in "theme" where this value holds, such as "dark"'}`))),
  ];
}

/** The page system.html shows all tokens and components of the project, and nothing else. */
function check(context) {
  const { slug, nodes, config, readText } = context;
  if (slug !== 'project' || !config.modules.includes('ux')) return [];
  const [tokens, components] = ['TOK', 'CMP'].map((kind) => [...nodes.values()].filter((node) => node.kind === kind));
  if (!tokens.length && !components.length) return [];
  const severity = isNewProduct(context) ? 'error' : 'note';
  if (!nodes.has(PAGE_ID)) {
    return [{
      id: null, file: null, severity,
      message: `There is no ${PAGE}, the page that shows every token and every component. ${RENDER}, then add an entry for each component`,
    }];
  }
  const text = readText(PAGE);
  if (text === null) return [];

  const error = (line, message) => ({ id: PAGE_ID, file: PAGE, line, message, severity: 'error' });
  const place = findPlace(text);
  const list = [];
  const marks = EMPTY_PLACE.replace('\n', ' ');
  if (!place) list.push(error(null, `has no place for the tokens: add these two lines once, before the components, and run ux render project: ${marks}`));
  // Here ux render project refuses to write, so nobody is sent there first.
  else if (!place.isFree) list.push(error(null, `${KEEP_ADVICE} ${marks}`));
  else if (!place.isWritten || !isCurrent(place, nodes)) list.push(error(null, `is older than tokens.json. ${RENDER}`));
  // The part that ux wrote is right, or was reported just now. Its lines stay, so that the others keep their numbers.
  const own = place ? text.slice(0, place.from) + text.slice(place.from, place.to).replace(/[^\n]/g, ' ') + text.slice(place.to) : text;
  const tags = toPlainTags(own);
  return [
    ...list,
    ...tokenProblems(tokens, nodes, severity),
    ...componentProblems(components, readEntries(own), severity),
    ...loadProblems(own, error),
    ...trickProblems(own, tags, error),
    ...variableProblems(tags, tokens, error),
    ...styleProblems(tags, tokens, severity, context),
  ];
}

module.exports = { rule: 'system-page', check };
