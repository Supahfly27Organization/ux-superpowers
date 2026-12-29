'use strict';

const path = require('node:path');
const { addressesIn, createPictures, resolveAddress } = require('./design-pictures.cjs');
const { decodeEntities, readMarkup } = require('./html.cjs');
const { refusal } = require('./support.cjs');
const { cleanText } = require('./text.cjs');

// Which artboard is which in a design that came back, and whether it came as a page or only as a picture. Texts in it are only
// compared with the names that were asked for.

const MAX_LISTED = 200;
const MAX_NAME = 200;

// ---- Names of files

/** A name without what an export changes in it: case, and the characters between the words. */
const keyOf = (text) => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
/** What exports and computers add at the end of a name: "copy", a number, the scale, a second ending. */
const ADDED = /-(?:copy|dc|\d{1,3}x?)$/;
/** Words that say that something does not count, or not any more. */
const SET_ASIDE = ['old', 'draft', 'drafts', 'unused', 'archive', 'archived', 'outdated', 'obsolete', 'rejected', 'deprecated', 'discarded', 'wip'];
/** Before the name of an artboard, these say it as well. "NEW" is what the prompt asks for when a state is new. */
const NOT_THIS = [...SET_ASIDE, 'new', 'not', 'no', 'without', 'missing', 'todo'];
const hasWord = (key, words) => key.split('-').some((word) => words.includes(word));

/** The artboard that a file or folder is named after, as {artboard, before: the key of what stands before the name}, or undefined. */
function findByFile(name, names) {
  let key = keyOf(name);
  for (;;) {
    let best;
    for (const [one, artboard] of names) {
      if ((key === one || key.endsWith(`-${one}`)) && one.length > (best?.length ?? 0)) best = { length: one.length, artboard };
    }
    if (best) return { artboard: best.artboard, before: key.slice(0, -best.length - 1) };
    const shorter = key.replace(ADDED, '');
    if (shorter === key) return undefined;
    key = shorter;
  }
}

/** A key without the IDs of the screens. A word in an ID says nothing about the file. */
const withoutIds = (key, screens) => screens.reduce((left, id) => left.replaceAll(`-${id}-`, '-'), `-${key}-`);

/** What the path of a file says: {own: the artboard or undefined, isEnd: more stands before the name, isSetAside}. */
function readFileName(rel, kind, names, screens) {
  const folders = path.posix.dirname(rel).split('/').map((part) => ({ part, found: findByFile(part, names) }));
  const base = path.posix.basename(rel, path.posix.extname(rel));
  const file = findByFile(base, names);
  // One folder for each artboard, with a page in it.
  const own = file ?? (kind === 'page' && keyOf(base) === 'index' ? folders.findLast(({ found }) => found)?.found : undefined);
  const others = [...folders.map(({ part, found }) => (found ? found.before : keyOf(part))), ...(file ? [] : [keyOf(base)])];
  const isSetAside = others.some((key) => hasWord(withoutIds(key, screens), SET_ASIDE))
    || (own !== undefined && hasWord(withoutIds(own.before, screens), NOT_THIS));
  return { own: own?.artboard, isEnd: Boolean(own?.before), isSetAside };
}

// ---- The elements of a page

/** Attributes that name an element. `data-artboard` is the one that the prompt asks for. */
const NAMING = ['id', 'aria-label', 'title', 'data-name', 'data-title', 'data-label', 'data-screen-label'];
/** Tags that only lead to an artboard or choose one. */
const POINTERS = ['a', 'button', 'option', 'label'];
/** Pointers whose words belong to a control. */
const CONTROLS = ['a', 'button', 'option'];
const VOID = ['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'];
const LISTS = ['ul', 'ol', 'dl', 'table', 'tbody', 'thead', 'tr'];
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figcaption'];
/** What ends without an end tag as soon as the same begins again. */
const ENDS_ITSELF = ['p', 'li', 'dt', 'dd', 'td', 'th', 'tr', 'option'];
/** What shows a picture, with the attributes that can hold its address. A script can fill the last two. */
const PICTURES = {
  img: ['src', 'data-src', 'srcset', 'data-srcset'], source: ['srcset', 'data-srcset'], image: ['href', 'xlink:href'], video: ['poster'],
  object: ['data'], embed: ['src'], iframe: ['src'], canvas: [],
};
const FIELDS = ['input', 'select', 'textarea'];
/**
 * An artboard with a picture that is larger than an icon, or of a size that nobody can tell, counts as a page only if it also has this many
 * controls and, outside them, this much text. In any doubt it is a picture: then its checks stay open, and the code is checked later.
 */
const ENOUGH = { controls: 3, text: 200 };
/** More elements than all pages of a design have. Each of them takes memory. */
const MAX_ELEMENTS = 1_000_000;
/** What looks like one of our names but was not asked for, such as one with a mistake in it. */
const LIKE_OURS = /^SCR-[a-z0-9-]{1,100}-[a-z2-7]{4}(?:--[a-z-]{1,40}--[a-z]{1,20}|[\s_-]{1,3}[a-z-]{1,40}[\s_-]{1,3}(?:narrow|medium|wide))$/i;
/** The name of an artboard that the designer added, as the prompt asks for it. */
const IS_NEW = /^NEW[\s:_-]+\S/;
const SEVERAL = Symbol('several names');

/**
 * An element or a text. In it: `text`, how much text there is besides names and the words of controls, `names`, how much of that is the
 * name of an artboard that the designer added, `controls`, `pictures`, and `large`,
 * those of them that are not known to be small. `label` is the name that it has itself, `inside` the one name in all of it, or SEVERAL.
 */
const makeElement = (tag, parent, index) => ({
  tag, parent, index, end: index, before: null, next: null, last: null, top: null, isIn: Boolean(parent?.isIn),
  leadsToLarge: Boolean(parent?.leadsToLarge),
  label: null, inside: null, labelled: 0, text: 0, names: 0, controls: 0, pictures: 0, large: 0,
});
const PARTS = ['text', 'names', 'controls', 'pictures', 'large'];
const addTo = (sum, element) => { for (const part of PARTS) sum[part] += element[part]; };

/** Adds up what is in each element. An element stands after its parent in the list. */
function sumUp(elements) {
  for (const element of elements.toReversed()) {
    const { parent, label } = element;
    if (label !== null) element.inside = element.inside === null || element.inside === label ? label : SEVERAL;
    if (!parent) continue;
    parent.end = Math.max(parent.end, element.end);
    addTo(parent, element);
    if (element.inside === null) continue;
    parent.labelled += 1;
    parent.inside = parent.inside === null || parent.inside === element.inside ? element.inside : SEVERAL;
  }
}

/**
 * Reads the page `rel` as {elements, notes: [{element, name, text, place}], title, scripts, links, hasScript}. A note is a name in the
 * page. Without `name` it is one that nobody asked for. Its place is "artboard" for data-artboard, "attribute" or "text". `links` are the
 * addresses of its scripts. `budget.left` is how many elements all pages may still have.
 */
function readElements({ rel, bytes }, names, pictures, budget) {
  const html = bytes.toString('utf8');
  const [blocks, sheets] = [[], []];
  for (const { type, name, text, attributes } of readMarkup(html)) {
    if (type === 'raw' && name === 'style') blocks.push(text);
    if (type === 'start' && name === 'link') sheets.push(decodeEntities(attributes.get('href') ?? ''));
  }
  const styles = pictures.stylesOf(rel, blocks, sheets);
  const root = makeElement('body', null, 0);
  const [elements, notes, scripts, links, pointers, open] = [[root], [], [], [], [], new Map()];
  let [current, title, hasScript] = [root, undefined, false];
  const nameOf = (value) => (value.length > MAX_NAME ? undefined : names.get(keyOf(decodeEntities(value))));
  const note = (element, value, place) => {
    const text = value.length > MAX_NAME ? '' : decodeEntities(value).trim();
    const name = nameOf(value);
    const isNew = IS_NEW.test(text) && (place === 'attribute' || HEADINGS.includes(current.tag));
    if (!text || !(name || place === 'artboard' || LIKE_OURS.test(text) || isNew)) return false;
    element.label ??= name ?? text;
    notes.push({ element, name, text, place });
    return true;
  };
  const add = (tag) => {
    budget.left -= 1;
    if (budget.left < 0) throw refusal(`Nothing was stored. The pages have more than ${MAX_ELEMENTS} elements together. Import a part of the design at a time`);
    const element = makeElement(tag, current, elements.length);
    if (current.last) [current.last.next, element.before] = [element, current.last];
    current.last = element;
    elements.push(element);
    return element;
  };
  const leave = () => {
    if (pointers.at(-1) === current) pointers.pop();
    open.set(current.tag, open.get(current.tag) - 1);
    current = current.parent;
  };
  const addressesOf = (tag, attributes) => (PICTURES[tag] ?? []).filter((name) => attributes.has(name)).flatMap((name) => {
    const value = decodeEntities(attributes.get(name)).trim();
    // A comma can also stand in a picture that is written into the list.
    return name.endsWith('srcset') ? value.split(/,\s+/).map((one) => one.trim().split(/\s/)[0]) : [value];
  });
  const countPictures = (element, tag, attributes) => {
    const addresses = addressesOf(tag, attributes);
    for (const address of [...addresses, ...addressesIn(decodeEntities(attributes.get('style') ?? ''))]) pictures.shows(rel, address);
    if (tag === 'a' && attributes.has('href')) {
      const address = decodeEntities(attributes.get('href'));
      pictures.shows(rel, address);
      element.leadsToLarge = pictures.leadsToLarge(rel, address);
    }
    const isBehind = styles.isBehind(tag, attributes);
    const isShown = Object.hasOwn(PICTURES, tag) && (tag !== 'source' || addresses.length > 0);
    if (isBehind || isShown || attributes.get('style')?.includes('url(')) element.pictures = 1;
    // A small picture that leads to a large one stands for it.
    if (isBehind || (element.pictures && element.leadsToLarge) || (isShown && (!addresses.length || addresses.some((address) => !pictures.isSmall(rel, address))))) element.large = 1;
  };
  const start = ({ name: tag, attributes }) => {
    if (['html', 'body', 'head'].includes(tag)) {
      if (tag !== 'head') countPictures(root, tag, attributes);
      return root;
    }
    if (ENDS_ITSELF.includes(tag) && current.tag === tag) leave();
    const element = add(tag);
    countPictures(element, tag, attributes);
    const isField = FIELDS.includes(tag) && attributes.get('type')?.toLowerCase() !== 'hidden';
    if (tag === 'button' || isField || (tag === 'a' && attributes.has('href'))) element.controls = 1;
    if (!VOID.includes(tag)) {
      current = element;
      if (POINTERS.includes(tag)) pointers.push(element);
      open.set(tag, (open.get(tag) ?? 0) + 1);
    }
    return element;
  };
  for (const part of readMarkup(html)) {
    if (part.type === 'start') {
      const { name: tag, attributes } = part;
      const element = start(part);
      if (tag === 'script' && attributes.has('src')) {
        hasScript = true;
        links.push(decodeEntities(attributes.get('src')));
      }
      if (attributes.has('data-artboard') && note(element, attributes.get('data-artboard'), 'artboard')) element.isIn = true;
      if (POINTERS.includes(tag) || VOID.includes(tag)) continue;
      for (const name of NAMING) if (attributes.has(name)) note(element, attributes.get(name), 'attribute');
    } else if (part.type === 'end') {
      if (!open.get(part.name)) continue;
      while (current.tag !== part.name) leave();
      leave();
    } else if (part.type === 'text') {
      if (!part.text.trim()) continue;
      const element = add('#text');
      const pointer = pointers.at(-1);
      const isNoted = !pointer && note(element, part.text, 'text');
      if (pointer && nameOf(part.text)) pointer.controls = 0; // It only chooses an artboard.
      else if (!nameOf(part.text) && !CONTROLS.includes(pointer?.tag)) element.text = part.text.trim().length;
      if (isNoted) element.names = element.text;
    } else if (part.name === 'title') {
      title ??= nameOf(part.text);
    } else if (part.name === 'script' && part.text.trim()) {
      hasScript = true;
      scripts.push(part.text);
    }
  }
  return { rel, elements, notes, title, scripts, links, hasScript };
}

/** Reads all pages, as Map(file to what readElements gives), with what is in each element added up. */
function readPages(files, names, pictures) {
  const budget = { left: MAX_ELEMENTS };
  const pages = new Map(files.filter(({ kind }) => kind === 'page').map((file) => [file, readElements(file, names, pictures, budget)]));
  for (const page of pages.values()) {
    sumUp(page.elements);
    page.mayDraw = page.hasScript && pictures.mayDraw(page.rel, page.scripts, page.links);
  }
  return pages;
}

// ---- What a page holds

/**
 * Whether content was built as a page or is only shown as a picture: "html", "image", or null when there is none. With `mayDraw`, a script
 * can put a picture into it. For an artboard that the designer added, its own name is no content.
 */
function judge({ text: all, names, controls, pictures, large }, mayDraw, isAdded = false) {
  const text = isAdded ? all - names : all;
  if ((large || mayDraw) && (text || controls || pictures) && !(controls >= ENOUGH.controls && text >= ENOUGH.text)) return 'image';
  if (text || controls) return 'html';
  return pictures ? 'image' : null;
}

/** The largest element around a name that holds no other name. A list or table of names is not one of them. */
function topOf(element) {
  const way = [];
  let at = element;
  while (!at.top) {
    way.push(at);
    const up = at.parent;
    const isPart = up?.parent && !LISTS.includes(up.tag) && up.inside === element.label && (up.label === element.label || up.labelled === 1);
    if (!isPart) at.top = at;
    else at = up;
  }
  for (const one of way) one.top = at.top;
  return at.top;
}

/** What belongs to a name: the element around it, and what follows it up to the next name. */
function judgeAround(top, isNamedItself, mayDraw, isAdded = false) {
  const own = judge(top, mayDraw, isAdded);
  if (own === 'image' || (own && isNamedItself) || !top.parent || LISTS.includes(top.parent.tag)) return own;
  const sum = { text: 0, names: 0, controls: 0, pictures: 0, large: 0 };
  addTo(sum, top);
  for (let next = top.next; next && next.inside === null; next = next.next) addTo(sum, next);
  const isBelowPicture = top.before?.inside === null && top.before.pictures > 0;
  return judge(sum, mayDraw, isAdded) ?? (isBelowPicture ? 'image' : null);
}

/**
 * Whether the artboards that the designer added are pages, as Map(name to "html" or "image"). One with nothing but its name, one that a
 * script names and one with a picture at any of its places is a picture.
 */
function judgeAdded(notes, mayDraw) {
  const [found, judged] = [new Map(), new Map()];
  const marked = new Set(notes.filter(({ place }) => place === 'artboard').map(({ text }) => text));
  for (const { element, text, place } of notes) {
    if (marked.has(text) && place !== 'artboard') continue;
    if (place === 'script') {
      if (!found.has(text)) found.set(text, 'image');
      continue;
    }
    const top = topOf(element);
    let one;
    if (place === 'artboard') one = judge(top, mayDraw, true) === 'image' ? 'image' : judge(element, mayDraw, true);
    else {
      // Many names can stand in one element, and what follows it is read once.
      if (!judged.has(top)) judged.set(top, judgeAround(top, place === 'attribute', mayDraw, true));
      one = judged.get(top);
    }
    found.set(text, one === 'html' && found.get(text) !== 'image' ? 'html' : 'image');
  }
  return found;
}

/**
 * The places of each name, as Map(name to [{element, isAttribute, isItself: the element has the name}]). A place inside another one of the
 * same name is left out.
 */
function placesOf(notes, elementOf) {
  const places = new Map();
  for (const { element, name, place } of notes) {
    if (!name || element.label !== name) continue;
    const found = elementOf(element);
    if (!places.has(name)) places.set(name, new Map());
    const known = places.get(name).get(found);
    places.get(name).set(found, {
      element: found, isAttribute: place !== 'text' || Boolean(known?.isAttribute), isItself: found === element || Boolean(known?.isItself),
    });
  }
  return new Map([...places].map(([name, found]) => {
    let end = -1;
    const outer = [...found.values()].sort((a, b) => a.element.index - b.element.index).filter(({ element }) => {
      if (element.index <= end) return false;
      end = element.end;
      return true;
    });
    return [name, outer];
  }));
}

/** Fields of the data in a script that name something. Any other, such as "next", only leads to it. */
const KEYS = ['name', 'title', 'label', 'id', 'artboard', 'aria-label', 'data-artboard', 'data-name', 'data-title', 'data-label', 'data-screen-label'];
const FIELD_IN_SCRIPT = /(?<![\w-])([\w-]{1,30})\\?["'`]?\s{0,5}[:=]\s{0,5}\\?["'`]\s{0,20}((?:SCR-|NEW[\s:_-])[^"'`<>\\\r\n]{1,160})\\?["'`]/gi;
const TEXT_IN_SCRIPT = />\s{0,20}(SCR-[^"'`<>\\\r\n]{6,160})</gi;

/** The names in the scripts of a page, as {counts: Map(name to how often), others: Set}. */
function readScripts(scripts, names) {
  const [counts, others] = [new Map(), new Set()];
  const add = (key, value) => {
    const name = names.get(keyOf(value));
    if (name) counts.set(name, (counts.get(name) ?? new Map()).set(key, (counts.get(name)?.get(key) ?? 0) + 1));
    else if (LIKE_OURS.test(value.trim()) || IS_NEW.test(value)) others.add(value.trim());
  };
  for (const script of scripts) {
    for (const [, key, value] of script.matchAll(FIELD_IN_SCRIPT)) if (KEYS.includes(key.toLowerCase())) add(key.toLowerCase(), value);
    for (const [, value] of script.matchAll(TEXT_IN_SCRIPT)) add('', value);
  }
  // The same artboard can have its name as a name and as a title.
  return { counts: new Map([...counts].map(([name, found]) => [name, Math.max(...found.values())])), others };
}

/**
 * The artboards in a page: {found: [{name, fidelity, weak}], unknown: [{name, why, fidelity}], title, whole}. `weak` says that a name was found
 * only by a "text" or a "script". `whole` is what the page as a whole is. `own` is the artboard that the file is
 * named after.
 */
function readPage({ elements: [root], notes, title, scripts, hasScript, mayDraw }, names, own) {
  // Nobody can see here what a script draws. It can be a picture.
  const drawn = hasScript ? { fidelity: 'image', weak: 'script' } : null;
  const [found, unknown] = [[], new Map()];
  const isMarked = notes.some(({ place }) => place === 'artboard');
  const marked = placesOf(notes.filter(({ place }) => place === 'artboard'), (element) => element);
  for (const [name, places] of marked) {
    for (const { element } of places) {
      // The picture can also stand beside the element that has the name.
      const fidelity = judge(topOf(element), mayDraw) === 'image' ? 'image' : judge(element, mayDraw);
      if (fidelity || drawn) found.push({ name, ...(fidelity ? { fidelity } : drawn) });
      else unknown.set(name, 'there is nothing in it');
    }
  }
  for (const [name, places] of placesOf(notes.filter(({ place }) => place !== 'artboard'), topOf)) {
    if (marked.has(name)) continue;
    for (const { element, isAttribute, isItself } of places) {
      const fidelity = judgeAround(element, isAttribute && isItself, mayDraw);
      if (fidelity && isMarked) unknown.set(name, 'only a text or an attribute has the name');
      else if (fidelity) found.push({ name, fidelity, ...(!isAttribute && { weak: 'text' }) });
    }
  }
  const inScripts = readScripts(isMarked ? [] : scripts, names);
  const inPage = new Set(found.map(({ name }) => name));
  for (const [name, count] of inScripts.counts) if (!inPage.has(name)) for (let i = 0; i < Math.min(count, 2); i += 1) found.push({ name, ...drawn });
  const others = [...notes.filter(({ name }) => !name), ...[...inScripts.others].map((text) => ({ text, place: 'script' }))];
  // "NEW ARRIVALS" can also be a heading in an artboard.
  const added = judgeAdded(others.filter(({ text, place, element }) =>
    place === 'artboard' || LIKE_OURS.test(text) || !(element?.isIn || (own && !found.length))), mayDraw);
  const left = [...added].slice(0, Math.max(0, MAX_LISTED - unknown.size)).map(([name, fidelity]) => ({ name, fidelity }));
  const fidelity = judge(root, mayDraw);
  return { found, unknown: [...[...unknown].map(([name, why]) => ({ name, why })), ...left], title, whole: fidelity ? { fidelity } : drawn };
}

// ---- Pictures that belong to a page

const ASSET_ENDING = /\.(?:png|jpe?g|gif|webp|avif|svg|pdf)(?![\w-])/gi;
const ASSET_NAME = /[^"'`()<>\\/=,|?#\r\n]+$/;
const baseKey = (name) => name.trim().normalize('NFC').toLowerCase();
/** The names of the pictures that the scripts, data and notes of a design speak of. */
function namedPictures(files, pages) {
  const texts = files.filter(({ rel, kind }) => kind === 'text' && !/\.css$/i.test(rel)).map(({ bytes }) => bytes.toString('utf8'));
  const scripts = [...pages.values()].flatMap((page) => page.scripts);
  const found = new Set();
  for (const text of [...texts, ...scripts]) {
    for (const { 0: ending, index } of text.matchAll(ASSET_ENDING)) {
      const [name] = ASSET_NAME.exec(text.slice(Math.max(0, index - 150), index)) ?? [];
      if (name) found.add(baseKey(name + ending));
    }
  }
  return found;
}

// ---- Titles in an index

/** A larger file is no index. */
const MAX_INDEX = 5 * 1024 * 1024;

/** The objects in a JSON text with their keys, as [key, object]. Nothing for a text that is no JSON. */
function* objectsIn(text) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return; // The files come from outside, and nothing depends on this one.
  }
  const open = [data];
  while (open.length) {
    const one = open.pop();
    if (one === null || typeof one !== 'object') continue;
    for (const [key, value] of Object.entries(one)) {
      if (value === null || typeof value !== 'object') continue;
      yield [key, value];
      open.push(value);
    }
  }
}

/**
 * The titles that JSON files give to pages and pictures of the design, as Map(file to title). Some tools keep the names of the artboards in
 * such an index, as { "boards": { "<path>": { "title": "<name>" } } }. The path starts at the folder of the index or of the design. A file
 * with two titles has none.
 */
function readTitles(files) {
  const byPath = new Map(files.filter(({ kind }) => ['page', 'picture'].includes(kind)).map((file) => [file.rel, file]));
  const titles = new Map();
  for (const { rel, kind, bytes } of files) {
    if (byPath.has(rel) || kind === 'rest' || !/\.json$/i.test(rel) || bytes.length > MAX_INDEX) continue;
    for (const [key, { title }] of objectsIn(bytes.toString('utf8'))) {
      if (typeof title !== 'string' || !title.trim() || title.length > MAX_NAME || !/\.\w{1,8}$/.test(key)) continue;
      const file = byPath.get(resolveAddress(rel, key)) ?? byPath.get(resolveAddress('', key));
      if (file) titles.set(file, titles.has(file) && titles.get(file) !== title ? null : title);
    }
  }
  return titles;
}

/** The artboard of a file, by its name and by its title in an index. `other` is the artboard in the title when the two contradict each other. */
function nameFile(file, title, names, screens) {
  const byName = readFileName(file.rel, file.kind, names, screens);
  if (!title) return byName;
  // As if the file had the title as its name. A slash in it is no folder.
  const byTitle = readFileName(`${title.replaceAll('/', ' ')}.x`, file.kind, names, screens);
  if (byName.isSetAside || byTitle.isSetAside) return { ...byName, isSetAside: true };
  if (!byTitle.own) return byName;
  if (byName.own && byName.own !== byTitle.own) return { ...byName, other: byTitle.own };
  return byTitle.isEnd && byName.own ? byName : byTitle;
}

// ---- All of it

const stored = ({ as, rel }) => `files/${as ?? rel}`;

/** Collects where each artboard was found, as add(name, {fidelity, weak}, file, isFile). */
function createHits() {
  const hits = new Map();
  const add = (name, { fidelity, weak }, file, isFile = false) => {
    if (!hits.has(name)) hits.set(name, { files: new Set(), counts: { html: 0, image: 0, file: 0 }, html: new Set(), image: new Set() });
    const hit = hits.get(name);
    hit.files.add(file);
    hit.counts[isFile ? 'file' : fidelity] += 1;
    hit[fidelity].add(weak);
  };
  return { hits, add };
}

/** Puts the picture of an artboard that the designer added to its place, if that is a page. Any other picture stays by itself. */
function joinPictures(unknown, pictures) {
  const places = Map.groupBy(unknown.filter(({ name, why, file }) => name && !why && !pictures.has(file)), ({ name }) => keyOf(name));
  return unknown.filter(({ file }) => {
    const found = pictures.has(file) && places.get(keyOf(path.posix.basename(file, path.posix.extname(file))));
    if (!found || found[0].picture || found.some(({ fidelity }) => fidelity !== 'html')) return true;
    found[0].picture = file;
    return false;
  });
}

/**
 * Compares what came back with the artboards that were asked for: {matched, missing, duplicate, unknown}. Two pages or two pictures of
 * one artboard are a duplicate, a page and its picture are not. `weak` names what a match rests on when it is less than the whole name
 * of a file or an attribute: "end" of a file name, "text" or "script".
 */
function matchArtboards({ artboards }, files) {
  const names = new Map(artboards.map(({ name }) => [keyOf(name), name]));
  const screens = [...new Set(artboards.map(({ name }) => keyOf(name.split('--')[0])))];
  const pictures = createPictures(files);
  const pages = readPages(files, names, pictures);
  const named = namedPictures(files, pages);
  const titles = readTitles(files);
  const { hits, add } = createHits();
  const unknown = [];
  for (const file of files) {
    const { rel, kind } = file;
    if (!['page', 'picture'].includes(kind)) continue;
    const place = stored(file);
    const title = titles.get(file) ?? undefined;
    const { own, isEnd, isSetAside, other } = nameFile(file, title, names, screens);
    // What can be an artboard that the designer added gets a fidelity. Any other has a reason, and has to be settled first.
    const leave = (name, why, fidelity = 'image') =>
      unknown.push({ file: place, ...(name && { name: cleanText(name, MAX_NAME) }), ...(why ? { why } : { fidelity }) });
    const end = isEnd ? { weak: 'end' } : {};
    if (isSetAside) leave(undefined, 'its name or title says that it does not count');
    else if (other) leave(other, 'the file is named after another artboard');
    else if (kind === 'picture') {
      if (own) add(own, { fidelity: 'image', ...end }, place, true);
      else if (!pictures.isShown(file) && !named.has(baseKey(path.posix.basename(rel)))) leave(title);
    } else {
      const page = readPage(pages.get(file), names, own);
      const inside = new Set(page.found.map(({ name }) => name));
      const isOther = own && (inside.size ? !inside.has(own) : page.title && page.title !== own);
      for (const { name, why, fidelity } of page.unknown) leave(name, why, fidelity);
      if (isOther) for (const name of inside.size ? inside : [page.title]) leave(name, 'the file is named after another artboard');
      else if (inside.size) {
        // The name of the file says the same as the text.
        const weakOf = ({ name, weak }) => (name === own && !isEnd && weak === 'text' ? undefined : weak);
        for (const one of page.found) add(one.name, { fidelity: one.fidelity, weak: weakOf(one) }, place);
      } else if ((own ?? page.title) && page.whole) add(own ?? page.title, { weak: own ? undefined : 'text', ...end, ...page.whole }, place);
      else if (own ?? page.title) leave(own ?? page.title, 'there is nothing in the page');
      else if (!page.unknown.length) leave(title, undefined, page.whole?.fidelity);
    }
  }
  const ownPictures = new Set(files.filter(({ kind }) => kind === 'picture').map(stored));
  const result = { matched: [], missing: [], duplicate: [], unknown: joinPictures(unknown, ownPictures) };
  for (const { name } of artboards) {
    const hit = hits.get(name);
    if (!hit) {
      result.missing.push(name);
      continue;
    }
    const fidelity = hit.counts.html ? 'html' : 'image';
    const weak = hit[fidelity].has(undefined) ? [] : [...hit[fidelity]];
    const isTwice = Object.values(hit.counts).some((count) => count > 1);
    result[isTwice ? 'duplicate' : 'matched'].push({ name, files: [...hit.files], fidelity, ...(weak.length && { weak }) });
  }
  return result;
}

module.exports = { MAX_LISTED, MAX_NAME, matchArtboards, stored };
