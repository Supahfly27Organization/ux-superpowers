'use strict';

const path = require('node:path');
const { DESIGNED } = require('../gates.cjs');
const { normalizeText, sha256 } = require('../hash.cjs');
const { isObject, isReason, isText } = require('../screen-states.cjs');
const { cleanText } = require('../text.cjs');

/**
 * The hash of every version of providers/manual/wireframe.css that was ever in the plugin, the current one last. A wireframe is
 * signed with its copy, so an entry is never removed: a new version of the plugin must not spoil an old signature.
 */
const STYLESHEETS = [
  '7a2cb3861992d52fc23b8bf1a62b0794615797f2faf1c3723fd318aecd8d7a3f',
];
const COPY = 'copy providers/manual/wireframe.css of the plugin, unchanged, into the folder of the wireframes, and list it in "files"';
const LINK = '<link rel="stylesheet" href="wireframe.css">';

const PARTS = ['focus', 'keyboard', 'feedback', 'undo', 'responsive'];
const WIDTHS = ['narrow', 'medium', 'wide'];
/** The windows that a wireframe shows. A drawing of the medium one is up to the author. */
const DRAWN = ['narrow', 'wide'];
const HOW = 'a text, or { "notApplicable": "<reason>" }';
/** How to fill these names. `responsive` has no reason for all of it: each width has its own. */
const howToGive = (names) => [
  ...(names.some((name) => name !== 'responsive') ? [`Give each ${HOW}`] : []),
  ...(names.includes('responsive') ? [`"responsive" is an object with a text or a reason for each of ${WIDTHS.join(', ')}`] : []),
].join('. ');
const MAX_NAMES = 8;

const quote = (value) => JSON.stringify(cleanText(String(value), 40));
const listNames = (names) => names.slice(0, MAX_NAMES).map((name) => cleanText(name, 40)).join(', ')
  + (names.length > MAX_NAMES ? ` and ${names.length - MAX_NAMES} more` : '');

// ---- Behavior of a screen

/** A text for a larger window made of these words alone says nothing about it: "The same, only wider". */
const EMPTY_WORDS = new Set(('a all and as at but by centered centred everything exactly identical in is it just larger layout like margins medium more '
  + 'narrow of on only same screen space stretched the to unchanged version wide wider width window with').split(' '));
const wordsOf = (text) => text.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
const saysNothing = (text) => wordsOf(text).every((word) => EMPTY_WORDS.has(word));

/** What is wrong with an object that has a text or a reason for each name. `asksForMissing` also names what is not there. */
function explainFields(value, names, { place, asksForMissing }) {
  if (!isObject(value)) return [`${place} must be an object with ${names.join(', ')}. ${howToGive(names)}`];
  const missing = asksForMissing ? names.filter((name) => !Object.hasOwn(value, name)) : [];
  const empty = names.filter((name) => name !== 'responsive' && Object.hasOwn(value, name) && !isText(value[name]) && !isReason(value[name]));
  const unknown = Object.keys(value).filter((name) => !names.includes(name));
  return [
    ...(missing.length ? [`${place} does not mention: ${missing.join(', ')}. ${howToGive(missing)}`] : []),
    ...(empty.length ? [`${place} has neither a text nor a reason for: ${empty.join(', ')}. ${howToGive(empty)}`] : []),
    ...(unknown.length ? [`${place} has unknown names: ${unknown.slice(0, MAX_NAMES).map(quote).join(', ')}. Use only ${names.join(', ')}`] : []),
  ];
}

/** The larger windows whose text only repeats another one. */
function repeatedWidths(responsive) {
  const seen = new Set();
  return WIDTHS.filter((width) => {
    const text = responsive[width];
    if (!isText(text)) return false;
    const words = wordsOf(text).join(' ');
    const isRepeated = seen.has(words) || (width !== 'narrow' && saysNothing(text));
    seen.add(words);
    return isRepeated;
  });
}

function explainBehavior(behavior, asksForMissing) {
  const problems = explainFields(behavior, PARTS, { place: '"behavior"', asksForMissing });
  if (!isObject(behavior) || !Object.hasOwn(behavior, 'responsive')) return problems;
  const { responsive } = behavior;
  if (isObject(responsive) && Object.hasOwn(responsive, 'notApplicable')) {
    return [...problems, `"behavior.responsive" gives one reason for all widths. Give each of ${WIDTHS.join(', ')} a text or a reason of its own. `
      + 'A reason comes from the content or the task, such as that nobody does this at a desk'];
  }
  problems.push(...explainFields(responsive, WIDTHS, { place: '"behavior.responsive"', asksForMissing }));
  const repeated = isObject(responsive) ? repeatedWidths(responsive) : [];
  if (repeated.length) {
    problems.push(`"behavior.responsive" says for ${repeated.join(' and ')} only that nothing changes. Say what the room is for, such as a list `
      + 'beside its detail, more columns or more rows, or why the content stays narrow on purpose');
  }
  return problems;
}

// ---- HTML

/** After the start of these, everything up to their end is text. */
const TEXT_ONLY = ['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes'];
const COMMENT = /<!--(?:-?>|[^]*?(?:--!?>|$))|<[!?][^>]*>?|<\/[^>]*>?/y;
const START = /<([a-z][^\s/>]*)/iy;
const GAP = /[\s/]*/y;
const ATTRIBUTE = /([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)(?:"|$)|'([^']*)(?:'|$)|([^\s>]*)))?/y;

function matchAt(pattern, text, index) {
  pattern.lastIndex = index;
  return pattern.exec(text);
}

/** The start tags of an HTML text as {name, attributes, line}, read as a browser does. Names are in lower case. */
function* readTags(text) {
  let [at, line, counted] = [text.indexOf('<'), 1, 0];
  while (at >= 0) {
    const skipped = matchAt(COMMENT, text, at);
    const start = skipped ? null : matchAt(START, text, at);
    if (!start) {
      at = text.indexOf('<', at + (skipped?.[0].length ?? 1));
      continue;
    }
    for (; counted < at; counted += 1) if (text[counted] === '\n') line += 1;
    const name = start[1].toLowerCase();
    const attributes = new Map();
    let end = START.lastIndex;
    for (;;) {
      end += matchAt(GAP, text, end)[0].length;
      const found = matchAt(ATTRIBUTE, text, end);
      if (!found) break;
      end = ATTRIBUTE.lastIndex;
      const key = found[1].toLowerCase();
      // The first one counts.
      if (!attributes.has(key)) attributes.set(key, found[2] ?? found[3] ?? found[4] ?? '');
    }
    yield { name, attributes, line };
    if (TEXT_ONLY.includes(name)) {
      const close = new RegExp(`</${name}(?=[\\s/>])`, 'gi');
      close.lastIndex = end;
      end = close.exec(text)?.index ?? text.length;
    }
    at = text.indexOf('<', end);
  }
}

const IMAGES = ['img', 'image', 'picture', 'source', 'svg', 'canvas', 'video', 'audio', 'object', 'embed', 'iframe', 'frame'];
/** Attributes with a color, a font or a file. `src` and `srcset` stand only on elements that are not allowed at all. */
const OWN_LOOK = ['style', 'bgcolor', 'background', 'color', 'bordercolor', 'face', 'mathcolor', 'mathbackground'];
const BODY_COLORS = ['text', 'link', 'vlink', 'alink'];

/** What a tag brings that is not in the stylesheet, to follow the name of the file, or null. Links have a function of their own. */
function explainOwn({ name, attributes }) {
  const type = attributes.get('type')?.trim().toLowerCase();
  if (IMAGES.includes(name) || (name === 'input' && type === 'image')) {
    return `has an image or a frame of its own, <${name}>: write what it shows into <div class="image">`;
  }
  if (name === 'style') return 'has a <style> of its own: use only the classes of wireframe.css';
  if (name === 'font' || name === 'basefont') return `has a font of its own, <${name}>: use only the classes of wireframe.css`;
  if (name === 'script') return 'has a script: a wireframe only shows where things stand, so draw another state as another view';
  if (name === 'base') return 'has <base>, which changes where the stylesheet comes from: remove it';
  if (name === 'meta' && attributes.get('http-equiv')?.trim().toLowerCase() === 'refresh') return 'leads to another page by itself: remove <meta http-equiv="refresh">';
  if (name === 'input' && type === 'color') return 'has a field with a color of its own: write what it shows into <div class="image">';
  const look = [...OWN_LOOK, ...(name === 'body' ? BODY_COLORS : [])].find((one) => attributes.has(one));
  if (look) return `has a look of its own in the attribute "${look}": use only the classes of wireframe.css`;
  const script = [...attributes.keys()].find((one) => /^on[a-z]/.test(one));
  return script ? `has a script in the attribute "${cleanText(script, 40)}": remove it` : null;
}

/** The project file that a link in `file` leads to, or null for any other address. */
function resolveLink(file, href) {
  const address = href.trim().replace(/[?#].*$/s, '');
  if (!address || /^[a-z][a-z\d+.-]*:|^[\\/]/i.test(address)) return null;
  try {
    return path.posix.join(path.posix.dirname(file), decodeURIComponent(address));
  } catch {
    return null; // A "%" that starts no character.
  }
}

// ---- Files of a wireframe

const isKnown = (text) => STYLESHEETS.includes(sha256(normalizeText(text)));
const classesOf = (css) => [...css.replace(/\/\*[^]*?\*\//g, '').matchAll(/\.([a-z][\w-]*)/gi)].map(([, name]) => name);

/** Collects problems of one file. The same one at several places is told once, at the first line. */
function createCollector(id, file) {
  const found = new Map();
  return {
    add(message, line = null, severity = 'error') {
      if (found.has(message)) found.get(message).more += 1;
      else found.set(message, { line, severity, more: 0 });
    },
    list: () => [...found].map(([message, { line, severity, more }]) =>
      ({ id, file, line, severity, message: more ? `${message} (and ${more} more)` : message })),
  };
}

/** Reads one page of a wireframe: its problems and the windows that it shows. */
function checkPage(node, file, text, { styles, classes, asksForMissing }) {
  const problems = createCollector(node.id, file);
  const windows = new Set();
  const unknown = new Set();
  let hasLink = false;
  for (const tag of readTags(text)) {
    const { name, attributes, line } = tag;
    const own = explainOwn(tag);
    if (own) problems.add(own, line);
    const names = attributes.get('class')?.split(/\s+/).filter(Boolean) ?? [];
    for (const one of names) if (classes && !classes.has(one)) unknown.add(one);
    if (attributes.has('data-window')) {
      const width = attributes.get('data-window');
      if (!WIDTHS.includes(width)) problems.add(`has a window with an unknown width, ${quote(width)}: use ${WIDTHS.join(', ')}`, line);
      else if (names.includes('window')) windows.add(width);
    }
    if (name !== 'link') continue;
    const target = resolveLink(file, attributes.get('href') ?? '');
    const isStyle = attributes.get('rel')?.trim().toLowerCase() === 'stylesheet';
    hasLink ||= isStyle;
    if (!isStyle || !target) problems.add(`loads something else than its stylesheet: the only link that a wireframe has is ${LINK}`, line);
    else if (!styles.has(target)) problems.add(`uses a stylesheet that the node does not list, so nobody signs it: ${COPY}`, line);
  }
  if (!hasLink && asksForMissing) problems.add(`has no stylesheet, so it looks different on each computer: ${COPY}. Then add ${LINK}`);
  if (unknown.size) problems.add(`has classes that wireframe.css does not have, so they do nothing: ${listNames([...unknown])}`, null, 'note');
  return { problems: problems.list(), windows };
}

function checkWire(node, { screens, readText, asksForMissing }) {
  const error = (file, message) => ({ id: node.id, file, message, severity: 'error' });
  const files = [...new Set(node.data.files.map((file) => path.posix.normalize(file)))];
  const pages = files.filter((file) => /\.html?$/i.test(file));
  const styles = new Set(files.filter((file) => /\.css$/i.test(file)));
  const others = files.filter((file) => !pages.includes(file) && !styles.has(file));
  // A file that does not exist is a problem of the rule "files".
  const sheets = [...styles].flatMap((file) => readText(file) ?? []);
  const known = sheets.filter(isKnown);
  const classes = known.length ? new Set(known.flatMap(classesOf)) : null;

  const texts = pages.map((file) => [file, readText(file)]);
  const read = texts.filter(([, text]) => text !== null).map(([file, text]) => checkPage(node, file, text, { styles, classes, asksForMissing }));
  const problems = [
    ...others.map((file) => error(file, 'is neither an HTML page nor the stylesheet: a wireframe has no other files. Write what an image shows into <div class="image">')),
    ...[...styles].filter((file) => { const text = readText(file); return text !== null && !isKnown(text); }).map((file) => error(file,
      `is no unchanged copy of the stylesheet of the plugin: ${COPY}. If it comes from a newer version of the plugin, update the plugin`)),
    ...read.flatMap((page) => page.problems),
  ];
  if (!asksForMissing) return problems;
  if (!node.deps.some((id) => id.startsWith('SCR-'))) problems.push(error(node.file, 'names no screen: add the ID of its SCR node to "deps"'));
  if (!pages.length) problems.push(error(node.file, 'lists no HTML page in "files"'));
  if (!pages.length || read.length < pages.length) return problems;
  const isNeeded = (width) => !screens.some(({ data }) => isReason(data.behavior?.responsive?.[width]));
  const lost = DRAWN.filter((width) => isNeeded(width) && !read.some(({ windows }) => windows.has(width)));
  if (lost.length) {
    problems.push(error(pages[0], `shows no window for: ${lost.join(', ')}. Add <div class="window" data-window="${lost[0]}">, or say in `
      + '"behavior.responsive" of the screen why nobody uses it that way'));
  }
  return problems;
}

// ---- Screens

/** Whether nobody builds the screen now: it says so itself, or every requirement that it serves does. */
function isOutOfScope(screen, nodes) {
  if (screen.data.outOfScope === true) return true;
  const found = new Set(screen.deps);
  // A Set gives also what is added while it is read.
  for (const id of found) if (['FLOW', 'US'].includes(nodes.get(id)?.kind)) for (const dep of nodes.get(id).deps) found.add(dep);
  const requirements = [...found].map((id) => nodes.get(id)).filter((node) => node?.kind === 'REQ');
  return requirements.length > 0 && requirements.every(({ data }) => data.outOfScope === true);
}

function checkScreen(screen, { nodes, drawn, asksForMissing }) {
  const problem = (severity, message) => ({ id: screen.id, file: screen.file, message, severity });
  const { behavior } = screen.data;
  const problems = behavior === undefined ? [] : explainBehavior(behavior, asksForMissing).map((message) => problem('error', message));
  if (!asksForMissing || isOutOfScope(screen, nodes)) return problems;
  if (behavior === undefined) {
    problems.push(problem('note', 'has no "behavior": the skill interaction-design adds it. A screen that is signed already gets it with its next change'));
  }
  if (!drawn.has(screen.id)) {
    problems.push(problem('error', 'has no wireframe: draw it with the skill wireframe-design, as a WIRE node with this screen in "deps". '
      + 'For a small change of an existing screen, the changed part is enough. What is signed stays signed until then'));
  }
  return problems;
}

/** Every screen says how it behaves, and has a grey wireframe in a narrow and in a wide window. */
function check({ changeType, nodes, readText }) {
  const asksForMissing = [...DESIGNED, 'unknown'].includes(changeType);
  const ofKind = (kind) => [...nodes.values()].filter((node) => node.kind === kind && node.scope === 'feature');
  const wires = ofKind('WIRE');
  const drawn = new Set(wires.flatMap(({ deps }) => deps));
  return [
    ...ofKind('SCR').flatMap((screen) => checkScreen(screen, { nodes, drawn, asksForMissing })),
    ...wires.flatMap((wire) => checkWire(wire, {
      screens: wire.deps.map((id) => nodes.get(id)).filter((node) => node?.kind === 'SCR'), readText, asksForMissing,
    })),
  ];
}

module.exports = { rule: 'wireframes', check, STYLESHEETS };
