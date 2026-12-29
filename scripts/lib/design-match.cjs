'use strict';

const path = require('node:path');
const { decodeEntities, readMarkup } = require('./html.cjs');
const { refusal } = require('./support.cjs');
const { cleanText } = require('./text.cjs');

// Which artboard is which in a design that came back, and whether it came as a page or only as a picture. Texts in it are only
// compared with the names that were asked for.

const MAX_LISTED = 200;
const MAX_NAME = 200;

/** An address with "%20" and the like as characters. */
function decodeAddress(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // A "%" that starts no character.
  }
}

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

/** What the path of a file says: {own: the artboard or undefined, isEnd: more stands before the name, isSetAside}. */
function readFileName(rel, kind, names) {
  const folders = path.posix.dirname(rel).split('/').map((part) => ({ part, found: findByFile(part, names) }));
  const base = path.posix.basename(rel, path.posix.extname(rel));
  const file = findByFile(base, names);
  // One folder for each artboard, with a page in it.
  const own = file ?? (kind === 'page' && keyOf(base) === 'index' ? folders.findLast(({ found }) => found)?.found : undefined);
  const others = [...folders.map(({ part, found }) => (found ? found.before : keyOf(part))), ...(file ? [] : [keyOf(base)])];
  const isSetAside = others.some((key) => hasWord(key, SET_ASIDE)) || (own !== undefined && hasWord(own.before, NOT_THIS));
  return { own: own?.artboard, isEnd: Boolean(own?.before), isSetAside };
}

// ---- The elements of a page

/** Attributes that name an element. `data-artboard` is the one that the prompt asks for. */
const NAMING = ['id', 'aria-label', 'title', 'data-name', 'data-title', 'data-label', 'data-screen-label'];
/** Tags that only lead to an artboard or choose one. */
const POINTERS = ['a', 'button', 'option', 'label'];
const VOID = ['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'];
const LISTS = ['ul', 'ol', 'dl', 'table', 'tbody', 'thead', 'tr'];
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figcaption'];
/** What ends without an end tag as soon as the same begins again. */
const ENDS_ITSELF = ['p', 'li', 'dt', 'dd', 'td', 'th', 'tr', 'option'];
const PICTURES = ['img', 'image', 'picture', 'video', 'object', 'embed', 'iframe', 'canvas'];
const FIELDS = ['input', 'select', 'textarea'];
/** Beside a picture, a text up to this length is taken for its caption. */
const MAX_CAPTION = 80;
/** A picture that stands in so many places is a logo or an icon, and no artboard. */
const SHARED = 3;
/** A longer address holds the picture itself. */
const MAX_ADDRESS = 2000;
/** More elements than all pages of a design have. Each of them takes memory. */
const MAX_ELEMENTS = 1_000_000;
/** What looks like one of our names but was not asked for, such as one with a mistake in it. */
const LIKE_OURS = /^SCR-[a-z0-9-]{1,100}-[a-z2-7]{4}(?:--[a-z-]{1,40}--[a-z]{1,20}|[\s_-]{1,3}[a-z-]{1,40}[\s_-]{1,3}(?:narrow|medium|wide))$/i;
/** The name of an artboard that the designer added, as the prompt asks for it. */
const IS_NEW = /^NEW[\s:_-]+\S/;
const SEVERAL = Symbol('several names');

const IN_STYLE = /url\(\s{0,20}["']?([^"')]{1,500})/i;

/**
 * An element or a text. In it: `text`, how much text there is besides names, `fields` with buttons, `pictures`, and `boards`, the pictures that are
 * named after an artboard. `label` is the name that it has itself, `inside` the one name in all of it, or SEVERAL.
 */
const makeElement = (tag, parent, index) => ({
  tag, parent, index, end: index, before: null, next: null, last: null, top: null, isIn: Boolean(parent?.isIn),
  label: null, inside: null, labelled: 0, text: 0, fields: 0, pictures: 0, boards: 0,
});
const PARTS = ['text', 'fields', 'pictures', 'boards'];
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
 * Reads a page as {elements, notes: [{element, name, text, place}], pictures: [{element, address}], title, scripts, hasScript}. A note is a name in the page. Without
 * `name` it is one that nobody asked for. Its place is "artboard" for data-artboard, "attribute" or "text". `budget.left`
 * is how many elements all pages may still have.
 */
function readElements(html, names, budget) {
  const root = makeElement('body', null, 0);
  const [elements, notes, pictures, scripts, open] = [[root], [], [], [], new Map()];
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
    open.set(current.tag, open.get(current.tag) - 1);
    current = current.parent;
  };
  const addPicture = (element, address = '') => {
    const isShort = address.length <= MAX_ADDRESS && !/^data:/i.test(address);
    pictures.push({ element, address: isShort ? decodeAddress(decodeEntities(address)).replace(/[?#].*$/s, '') : '' });
  };
  const start = ({ name: tag, attributes }) => {
    if (['html', 'body', 'head'].includes(tag)) return root;
    if (ENDS_ITSELF.includes(tag) && current.tag === tag) leave();
    const element = add(tag);
    if (PICTURES.includes(tag)) addPicture(element, attributes.get('src') ?? attributes.get('href') ?? attributes.get('data'));
    const inStyle = IN_STYLE.exec(attributes.get('style')?.slice(0, 10_000) ?? '');
    if (inStyle) addPicture(element, inStyle[1]);
    if (tag === 'button' || (FIELDS.includes(tag) && attributes.get('type')?.toLowerCase() !== 'hidden')) element.fields = 1;
    if (!VOID.includes(tag)) {
      current = element;
      open.set(tag, (open.get(tag) ?? 0) + 1);
    }
    return element;
  };
  for (const part of readMarkup(html)) {
    if (part.type === 'start') {
      const { name: tag, attributes } = part;
      const element = start(part);
      if (tag === 'script' && attributes.has('src')) hasScript = true;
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
      if (!POINTERS.some((tag) => open.get(tag))) note(element, part.text, 'text');
      if (!nameOf(part.text)) element.text = part.text.trim().length;
      else if (current.tag === 'button') current.fields = 0; // It chooses an artboard.
    } else if (part.name === 'title') {
      title ??= nameOf(part.text);
    } else if (part.name === 'script' && part.text.trim()) {
      hasScript = true;
      scripts.push(part.text);
    }
  }
  return { elements, notes, pictures, title, scripts, hasScript };
}

/** Reads all pages, as Map(file to what readElements gives), with what is in each element added up. */
function readPages(files, names) {
  const budget = { left: MAX_ELEMENTS };
  const pages = new Map(files.filter(({ kind }) => kind === 'page').map((file) => [file, readElements(file.bytes.toString('utf8'), names, budget)]));
  const places = new Map();
  const nameIn = (address) => path.posix.basename(address);
  const all = [...pages.values()].flatMap(({ pictures }) => pictures);
  for (const { address } of all) places.set(nameIn(address), (places.get(nameIn(address)) ?? 0) + 1);
  const isBoard = new Map([...places.keys()].map((name) => [name, Boolean(findByFile(path.posix.basename(name, path.posix.extname(name)).slice(-MAX_NAME), names))]));
  for (const { element, address } of all) {
    const name = nameIn(address);
    if (isBoard.get(name)) element.boards = 1;
    if (isBoard.get(name) || !address || places.get(name) < SHARED) element.pictures = 1;
  }
  for (const { elements } of pages.values()) sumUp(elements);
  return pages;
}

// ---- What a page holds

/** Whether content was built as a page or is only shown as a picture: "html", "image", or null when there is none. */
function judge({ text, fields, pictures, boards }) {
  if (boards) return 'image';
  if (fields || text > (pictures ? MAX_CAPTION : 0)) return 'html';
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
function judgeAround(top, isNamedItself) {
  const own = judge(top);
  if (own === 'image' || (own && isNamedItself) || !top.parent || LISTS.includes(top.parent.tag)) return own;
  const sum = { text: 0, fields: 0, pictures: 0, boards: 0 };
  addTo(sum, top);
  for (let next = top.next; next && next.inside === null; next = next.next) addTo(sum, next);
  const isBelowPicture = top.before?.inside === null && top.before.pictures > 0;
  return judge(sum) ?? (isBelowPicture ? 'image' : null);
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
 * The artboards in a page: {found: [{name, fidelity, weak}], unknown: [{name, why}], title, whole}. `weak` says that a name was found
 * only by a "text" or a "script". `whole` is what the page as a whole is. `own` is the artboard that the file is named after, and
 * `showsPictures` says that pictures which came with it are named in it.
 */
function readPage({ elements: [root], notes, title, scripts, hasScript }, names, { own, showsPictures }) {
  // Nobody can see here what a script draws. If there are pictures for it, it can be them.
  const drawn = hasScript ? { fidelity: showsPictures ? 'image' : 'html', weak: 'script' } : null;
  const [found, unknown] = [[], new Map()];
  const isMarked = notes.some(({ place }) => place === 'artboard');
  const marked = placesOf(notes.filter(({ place }) => place === 'artboard'), (element) => element);
  for (const [name, places] of marked) {
    for (const { element } of places) {
      const fidelity = judge(element);
      if (fidelity || drawn) found.push({ name, ...(fidelity ? { fidelity } : drawn) });
      else unknown.set(name, 'there is nothing in it');
    }
  }
  for (const [name, places] of placesOf(notes.filter(({ place }) => place !== 'artboard'), topOf)) {
    if (marked.has(name)) continue;
    for (const { element, isAttribute, isItself } of places) {
      const fidelity = judgeAround(element, isAttribute && isItself);
      if (fidelity && isMarked) unknown.set(name, 'only a text or an attribute has the name');
      else if (fidelity) found.push({ name, fidelity, ...(!isAttribute && { weak: 'text' }) });
    }
  }
  const inScripts = readScripts(isMarked ? [] : scripts, names);
  const inPage = new Set(found.map(({ name }) => name));
  for (const [name, count] of inScripts.counts) if (!inPage.has(name)) for (let i = 0; i < Math.min(count, 2); i += 1) found.push({ name, ...drawn });
  const others = [...notes.filter(({ name }) => !name), ...[...inScripts.others].map((text) => ({ text, place: 'script' }))];
  for (const { text, place, element } of others) {
    // "NEW ARRIVALS" can also be a heading in an artboard.
    if (place !== 'artboard' && !LIKE_OURS.test(text) && (element?.isIn || (own && !found.length))) continue;
    if (unknown.size < MAX_LISTED) unknown.set(text, undefined);
  }
  const fidelity = judge(root);
  return { found, unknown: [...unknown].map(([name, why]) => ({ name, why })), title, whole: fidelity ? { fidelity } : drawn };
}

// ---- Pictures that belong to a page

const ASSET_NAME = /[^"'`()<>\\/=,|?#\r\n]{1,150}\.(?:png|jpe?g|gif|webp|avif|svg|pdf)(?![\w-])/gi;
/** Content that stands in the page itself. It can be most of an export, and names no file. */
const EMBEDDED = /data:[\w/+.-]{1,60};base64,[\w+/=%-]*/gi;
const baseKey = (text) => decodeAddress(text).trim().normalize('NFC').toLowerCase();
const pictureKey = ({ rel }) => baseKey(path.posix.basename(rel));

/** The names of the pictures that a page, a style or a script uses. */
const usedBy = ({ bytes }) => new Set([...bytes.toString('utf8').replace(EMBEDDED, '').matchAll(ASSET_NAME)].map(([name]) => baseKey(name)));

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

/**
 * Compares what came back with the artboards that were asked for: {matched, missing, duplicate, unknown}. Two pages or two pictures of
 * one artboard are a duplicate, a page and its picture are not. `weak` names what a match rests on when it is less than the whole name
 * of a file or an attribute: "end" of a file name, "text" or "script".
 */
function matchArtboards({ artboards }, files) {
  const names = new Map(artboards.map(({ name }) => [keyOf(name), name]));
  const pages = readPages(files, names);
  const { hits, add } = createHits();
  const unknown = [];
  const uses = new Map(files.filter(({ kind }) => ['page', 'text'].includes(kind)).map((file) => [file, usedBy(file)]));
  const used = new Set([...uses.values()].flatMap((found) => [...found]));
  const photos = new Set(files.filter(({ rel, kind }) => kind === 'picture' && !/\.svg$/i.test(rel)).map(pictureKey));
  for (const file of files) {
    const { rel, kind } = file;
    if (!['page', 'picture'].includes(kind)) continue;
    const place = stored(file);
    const { own, isEnd, isSetAside } = readFileName(rel, kind, names);
    const leave = (name, why) => unknown.push({ file: place, ...(name && { name: cleanText(name, MAX_NAME) }), ...(why && { why }) });
    const end = isEnd ? { weak: 'end' } : {};
    if (isSetAside) leave(undefined, 'its name says that it does not count');
    else if (kind === 'picture') {
      if (own) add(own, { fidelity: 'image', ...end }, place, true);
      else if (!used.has(pictureKey(file))) leave();
    } else {
      const page = readPage(pages.get(file), names, { own, showsPictures: [...uses.get(file)].some((name) => photos.has(name)) });
      const inside = new Set(page.found.map(({ name }) => name));
      const isOther = own && (inside.size ? !inside.has(own) : page.title && page.title !== own);
      for (const { name, why } of page.unknown) leave(name, why);
      if (isOther) for (const name of inside.size ? inside : [page.title]) leave(name, 'the file is named after another artboard');
      else if (inside.size) {
        // The name of the file says the same as the text.
        const weakOf = ({ name, weak }) => (name === own && !isEnd && weak === 'text' ? undefined : weak);
        for (const one of page.found) add(one.name, { fidelity: one.fidelity, weak: weakOf(one) }, place);
      } else if ((own ?? page.title) && page.whole) add(own ?? page.title, { weak: own ? undefined : 'text', ...end, ...page.whole }, place);
      else if (own ?? page.title) leave(own ?? page.title, 'there is nothing in the page');
      else if (!page.unknown.length) leave();
    }
  }
  const result = { matched: [], missing: [], duplicate: [], unknown };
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

module.exports = { MAX_LISTED, MAX_NAME, decodeAddress, matchArtboards, stored };
