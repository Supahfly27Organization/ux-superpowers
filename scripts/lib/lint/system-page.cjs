'use strict';

const { featureSlugs } = require('../artifacts.cjs');
const { findColors } = require('../color.cjs');
const { declarationsOf } = require('../css.cjs');
const { decodeEntities, readMarkup } = require('../html.cjs');
const { findStyles } = require('../style-source.cjs');
const { EMPTY_PLACE, cssValue, findPlace, isCurrent, themeOf, variableOf } = require('../system-page.cjs');
const { cleanText, lineFinder } = require('../text.cjs');
const { knownColors } = require('../token-values.cjs');
const { typeProblems } = require('../type-problems.cjs');
const { colorProblems, spacingProblem, spacingValues } = require('./components.cjs');

const PAGE = 'docs/ux-superpowers/project/system.html';
const PAGE_ID = 'DOC-system-root';
const RENDER = 'Run ux render project';
/** The fields of a component whose values the page shows, with the last word of the attribute that says so. */
const SHOWN = { variants: 'variant', states: 'state', widths: 'width' };
/** Without anything in them, these show nothing. */
const BOXES = ['div', 'span', 'p', 'section', 'figure', 'li', 'td'];

const keyOf = (text) => text.trim().replace(/\s+/g, ' ').toLowerCase();
const textsIn = (value) => [value].flat().filter((one) => typeof one === 'string' && one.trim());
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
  let [entry, depth, hidden, waiting] = [null, 0, 0, []];
  const show = () => {
    for (const [name, value] of waiting) entry?.shown[name].set(keyOf(value), value);
    waiting = [];
  };
  for (const part of readMarkup(html)) {
    if (part.name === 'template') hidden += part.type === 'start' ? 1 : -1;
    if (hidden > 0 || part.name === 'template') continue;
    if (part.type === 'start') {
      const { name, attributes, line } = part;
      show();
      const id = attributes.get('id') ?? '';
      if (id.startsWith('CMP-')) {
        entry = { id, name, line, text: '', isElsewhere: false, shown: Object.fromEntries(Object.values(SHOWN).map((one) => [one, new Map()])) };
        entries.push(entry);
        depth = 0;
      } else if (entry?.name === name) depth += 1;
      if (!entry) continue;
      entry.text += ` ${[...attributes.values()].join(' ')}`;
      if (name === 'a' && attributes.get('data-shown-in') && attributes.get('href')) entry.isElsewhere = true;
      waiting = Object.values(SHOWN).filter((one) => attributes.get(`data-show-${one}`))
        .map((one) => [one, decodeEntities(attributes.get(`data-show-${one}`))]);
      if (!BOXES.includes(name)) show();
    } else if (part.type === 'end') {
      waiting = [];
      if (entry?.name === part.name) {
        if (depth === 0) entry = null;
        else depth -= 1;
      }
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
  const lacks = entry.isElsewhere && data.exists ? [] : fields.flatMap(({ name, wanted, shown }) => {
    const missing = wanted.filter((one) => !shown.has(keyOf(one)));
    return missing.length ? [`${name} ${quoteAll(missing)}`] : [];
  });
  const odd = fields.flatMap(({ name, wanted, shown }) => {
    const others = [...shown].filter(([key]) => !wanted.some((one) => keyOf(one) === key)).map(([, one]) => one);
    return others.length ? [`${name} ${quoteAll(others)}`] : [];
  });
  const files = textsIn(data.exists).filter((file) => !entry.text.includes(file));
  const parts = [
    ...(lacks.length ? [`does not show the ${lacks.join(', the ')}: add an example with the attribute data-show-variant, data-show-state or data-show-width`] : []),
    ...(odd.length ? [`shows the ${odd.join(', the ')}, which ${id} does not have in components.json: add it there, or take it out here`] : []),
    ...(files.length ? [`does not say that the code has this component: name ${files.map((file) => cleanText(file, 100)).join(', ')}`] : []),
  ];
  return parts.length ? parts.join('. It ') : null;
}

function componentProblems(components, entries, severity) {
  const byId = Map.groupBy(entries, ({ id }) => id);
  const problem = (id, line, message) => ({ id, file: PAGE, line, message, severity });
  return [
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
function loadProblems(html, error) {
  const found = [];
  const isOwn = (address) => /^(?:data:|#|$)/i.test(address.trim());
  const add = (line, what) => found.push(error(line, `has ${what}. The signature covers only this file, so it loads nothing and runs nothing: `
    + 'put what people see into the page as HTML, CSS or a data: address'));
  const readCss = (css, line) => {
    for (const [, address] of css.matchAll(/(?:@import\s+(?:url\()?|url\()\s*["']?([^"')\s;]*)/gi)) {
      if (!isOwn(address)) add(line, `the address ${cleanText(address, 80)} in its CSS`);
    }
  };
  let line = 1;
  for (const part of readMarkup(html)) {
    if (part.type === 'raw' && part.name === 'style') readCss(part.text, line);
    if (part.type !== 'start') continue;
    const { name, attributes } = part;
    line = part.line;
    if (['script', 'iframe', 'object', 'embed'].includes(name)) {
      add(line, `the element <${name}>`);
      continue;
    }
    // A link that a person follows loads nothing by itself.
    for (const key of ['src', 'srcset', 'poster', ...(['a', 'area'].includes(name) ? [] : ['href', 'xlink:href'])]) {
      if (attributes.has(key) && !isOwn(attributes.get(key))) add(line, `the address ${cleanText(attributes.get(key), 80)} in <${name}>`);
    }
    readCss(attributes.get('style') ?? '', line);
  }
  return found;
}

/** Variables that say something else than tokens.json. */
function variableProblems(html, tokens, error) {
  const declarations = [...declarationsOf(PAGE, html)];
  const names = new Set(tokens.map(variableOf));
  const own = declarations.filter(({ name }) => name.startsWith('--'));
  const known = new Set([...names, ...own.map(({ name }) => name)]);
  const lost = new Map();
  for (const { value, line } of declarations) {
    for (const [, name] of value.matchAll(/var\(\s*(--[\w-]+)/g)) if (!known.has(name) && !lost.has(name)) lost.set(name, line);
  }
  return [
    ...own.filter(({ name }) => names.has(name)).map(({ name, line }) => error(line, `gives ${name} a value of its own. Only tokens.json does that`)),
    ...own.filter(({ name, value }) => !names.has(name) && (findColors(value).length || /(?<![\w.-])\d*\.?\d+(?:px|rem)\b/.test(value)))
      .map(({ name, value, line }) => error(line, `sets ${name} to ${cleanText(value, 60)}: name a token there`)),
    ...[...lost].map(([name, line]) => error(line, `uses ${name}, and no token has this name: use one of tokens.json, or add it there`)),
  ];
}

/** Colors, type, corners and distances that stand on the page themselves. The same rules hold for the code of components. */
function styleProblems(html, tokens, severity, context) {
  const file = { id: PAGE_ID, file: PAGE, text: html, styles: findStyles(PAGE, html, { isShown: true }), lineOf: lineFinder(html) };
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
  const plain = Map.groupBy(tokens.filter((node) => !themeOf(node)), variableOf);
  return [
    ...tokens.filter((node) => cssValue(node, nodes) === null).map((node) => problem(node, 'has a value that the page cannot show: write it as it stands in CSS')),
    ...[...plain].flatMap(([name, [first, ...others]]) => others.map((node) => problem(node,
      `has the name ${name}, like ${first.id}, so the page shows only that one: say in "theme" where this value holds, such as "dark"`))),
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
  if (!place) list.push(error(null, `has no place for the tokens: add these two lines once, before the components, and run ux render project: ${EMPTY_PLACE.replace('\n', ' ')}`));
  else if (!isCurrent(place, nodes)) list.push(error(null, `is older than tokens.json. ${RENDER}`));
  else if (!place.isIntact) list.push(error(null, `has a list of tokens that was edited by hand. ${RENDER}, and change values in tokens.json`));
  // The part that ux wrote is right, or was reported just now. Its lines stay, so that the others keep their numbers.
  const own = place ? text.slice(0, place.from) + text.slice(place.from, place.to).replace(/[^\n]/g, ' ') + text.slice(place.to) : text;
  return [
    ...list,
    ...tokenProblems(tokens, nodes, severity),
    ...componentProblems(components, readEntries(own), severity),
    ...loadProblems(own, error),
    ...variableProblems(own, tokens, error),
    ...styleProblems(own, tokens, severity, context),
  ];
}

module.exports = { rule: 'system-page', check };
