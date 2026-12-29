'use strict';

const path = require('node:path');
const { declarationsIn } = require('./css.cjs');
const { decodeEntities } = require('./html.cjs');

// The pictures of a design that came back: how large they are, and where its pages and styles show them.

/** A picture up to this size on its longer side is a logo or an icon, and cannot be the artboard itself. */
const SMALL = 320;
/** So much of a picture that stands in the page itself is read. The size is at the start. */
const MAX_EMBEDDED = 140_000;

// ---- Addresses

/** An address with "%20" and the like as characters. */
function decodeAddress(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // A "%" that starts no character.
  }
}

/** The path that an address in the file `rel` leads to, from the folder of the design. Null for the network, for data and for a place in the page. */
function resolveAddress(rel, address) {
  const place = address.trim().replace(/[?#].*$/s, '');
  if (!place || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(place)) return null;
  const file = decodeAddress(place).replaceAll('\\', '/');
  return path.posix.normalize(file.startsWith('/') ? file.replace(/^\/+/, '') : path.posix.join(path.posix.dirname(rel), file));
}
const keyOf = (rel) => rel.normalize('NFC').toLowerCase();

const IN_STYLE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))|["']([^"'()\s]{1,500}\.(?:png|jpe?g|gif|webp|avif|svg))["']/gi;
/** The addresses in a value of CSS. */
const addressesIn = (value) => [...value.matchAll(IN_STYLE)].map((found) => (found[1] ?? found[2] ?? found[3] ?? found[4]).trim())
  .filter((address) => address && !address.startsWith('#'));

// ---- Sizes

/** The longer side that the frame header of a JPEG gives. */
function jpegSize(bytes) {
  for (let at = 2; at + 9 <= bytes.length && bytes[at] === 0xff;) {
    const mark = bytes[at + 1];
    if (mark === 0xff) at += 1; // A filler.
    else if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return Math.max(bytes.readUInt16BE(at + 5), bytes.readUInt16BE(at + 7));
    else at += 2 + bytes.readUInt16BE(at + 2);
  }
  return null;
}

function webpSize(bytes) {
  const kind = bytes.toString('latin1', 12, 16);
  if (kind === 'VP8X') return Math.max(bytes.readUIntLE(24, 3), bytes.readUIntLE(27, 3)) + 1;
  if (kind === 'VP8 ') return Math.max(bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff);
  if (kind !== 'VP8L') return null;
  const bits = bytes.readUInt32LE(21);
  return Math.max(bits & 0x3fff, (bits >>> 14) & 0x3fff) + 1;
}

/** An AVIF gives a size for each of its parts. The whole is the largest. */
function avifSize(bytes) {
  let size = null;
  for (let at = bytes.indexOf('ispe'); at >= 0 && at < 65_536; at = bytes.indexOf('ispe', at + 1)) {
    size = Math.max(size, bytes.readUInt32BE(at + 8), bytes.readUInt32BE(at + 12));
  }
  return size;
}

function svgSize(text) {
  const [tag] = /<svg\b[^>]{0,5000}/i.exec(text) ?? [];
  if (!tag) return null;
  const [width, height] = ['width', 'height'].map((name) => new RegExp(`\\s${name}\\s*=\\s*["']?\\s*([\\d.]+)(?:px)?\\s*["'\\s>]`, 'i').exec(tag)?.[1]);
  if (width && height) return Math.max(Number(width), Number(height)) || null;
  const box = /\sviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag);
  return box ? Math.max(Number(box[1]), Number(box[2])) || null : null;
}

/** The longer side of a picture in pixels, by what is in the file, or null when nobody can tell. */
function sizeOf(bytes) {
  const start = bytes.toString('latin1', 0, 12);
  try {
    if (start.startsWith('\x89PNG')) return bytes.toString('latin1', 12, 16) === 'IHDR' ? Math.max(bytes.readUInt32BE(16), bytes.readUInt32BE(20)) : null;
    if (start.startsWith('GIF8')) return Math.max(bytes.readUInt16LE(6), bytes.readUInt16LE(8));
    if (start.startsWith('\xff\xd8')) return jpegSize(bytes);
    if (start.startsWith('RIFF') && start.endsWith('WEBP')) return webpSize(bytes);
    if (start.slice(4, 8) === 'ftyp') return avifSize(bytes);
    return svgSize(bytes.toString('utf8', 0, MAX_EMBEDDED));
  } catch (error) {
    if (error.code === 'ERR_OUT_OF_RANGE' || error.code === 'ERR_BUFFER_OUT_OF_BOUNDS') return null; // The file ends too early.
    throw error;
  }
}

/** The bytes at the start of a picture that stands in an address, or null. */
function readEmbedded(address) {
  const [head, type] = /^data:([^,]{0,200}),/i.exec(address) ?? [];
  if (!head) return null;
  const content = address.slice(head.length, head.length + MAX_EMBEDDED);
  return /;base64$/i.test(type.trim()) ? Buffer.from(decodeAddress(content), 'base64') : Buffer.from(decodeAddress(content));
}

// ---- What is shown where

/** Adds a value to a list in a Map. */
function addTo(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}

const SCRIPT_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/i;
const NAMES_PICTURE = /\.(?:png|jpe?g|gif|webp|avif|svg)\b/i;
const PICTURE_ADDRESS = /^[^?#]{1,2000}\.(?:png|jpe?g|gif|webp|avif|svg)(?:[?#]|\s*$)/i;
const ESCAPED = 0xe000;

/** A selector without what stands in its brackets, or null when a bracket never ends. */
function withoutBrackets(selector) {
  const parts = [];
  let [depth, start, isInSquare] = [0, 0, false];
  for (let i = 0; i < selector.length; i += 1) {
    const one = selector[i];
    if (isInSquare) {
      isInSquare = one !== ']';
      if (!isInSquare && !depth) start = i + 1;
      continue;
    }
    if (one !== '[' && one !== '(' && !(one === ')' && depth)) continue;
    if (one !== ')' && !depth) parts.push(selector.slice(start, i));
    if (one === '[') isInSquare = true;
    else depth += one === '(' ? 1 : -1;
    if (one === ')' && !depth) start = i + 1;
  }
  return depth || isInSquare ? null : parts.join('') + selector.slice(start);
}

/**
 * What the last part of each selector asks for, as {classes, ids, tags}: one class, else one ID, else the tag. It asks for less than the
 * selector, so an element can be found too often, but none is missed.
 */
function targetsOf(selector) {
  const found = { classes: [], ids: [], tags: [] };
  // An escaped character is part of a name, also a comma or a bracket.
  const text = withoutBrackets(selector.replace(/\\([\x20-\x7e])/g, (_, one) => String.fromCharCode(ESCAPED + one.charCodeAt(0))));
  if (text === null) return { ...found, tags: ['*'] };
  const plain = (name) => name.replace(/[\ue000-\ue0ff]/g, (one) => String.fromCharCode(one.charCodeAt(0) - ESCAPED));
  for (const one of text.split(',')) {
    const last = one.trim().split(/[\s>+~]+/).at(-1).replace(/::?[\w-]+/g, '');
    const names = [...last.matchAll(/([.#]?)([^.#&*]+)/g)];
    const [part] = [names.findLast(([, mark]) => mark === '.'), names.findLast(([, mark]) => mark === '#'), names[0]].filter(Boolean);
    if (!part) found.tags.push(/&/.test(last) ? null : '*');
    else (part[1] === '.' ? found.classes : part[1] === '#' ? found.ids : found.tags).push(part[1] ? plain(part[2]) : part[2].toLowerCase());
  }
  return found;
}

/**
 * Answers for all files of a design:
 * - isSmall(rel, address): whether a picture named in the file `rel` is known to be small. One that is not there, or not known, is none.
 * - stylesOf(rel, blocks, links): which elements of a page get a picture that is not small, from its style blocks and stylesheets
 * - leadsToLarge(rel, address): whether a link leads to a picture that is not small
 * - shows(rel, address): notes that a page shows this picture
 * - isShown(rel): whether a page or style shows this picture file
 * - mayDraw(rel, scripts, links): whether a script of the page can show a picture that nothing else shows
 */
function createPictures(files) {
  const byKey = new Map(files.map((file) => [keyOf(file.rel), file]));
  const [sizes, shown, sheets] = [new Map(), new Set(), new Map()];
  const fileAt = (rel, address) => {
    const target = resolveAddress(rel, address);
    return target === null ? undefined : byKey.get(keyOf(target));
  };
  const isSmallFile = (file) => {
    if (!sizes.has(file)) sizes.set(file, sizeOf(file.bytes));
    return sizes.get(file) !== null && sizes.get(file) <= SMALL;
  };
  const isSmall = (rel, address) => {
    const file = fileAt(rel, address);
    if (file) return isSmallFile(file);
    const size = sizeOf(readEmbedded(address.trim()) ?? Buffer.alloc(0));
    return size !== null && size <= SMALL;
  };
  const leadsToLarge = (rel, address) => {
    const file = fileAt(rel, address);
    const isPicture = file ? file.kind === 'picture' : /^\s*data:image\//i.test(address) || PICTURE_ADDRESS.test(address);
    return isPicture && !isSmall(rel, address);
  };
  const shows = (rel, address) => {
    const file = fileAt(rel, address);
    if (file) shown.add(file);
  };

  /** A stylesheet as {uses: [{selector, name, isLarge, variables}], imports}. */
  const readSheet = (rel, css) => {
    const uses = [];
    for (const { name, value, inside } of declarationsIn(css)) {
      const addresses = addressesIn(value);
      const variables = [...value.matchAll(/var\(\s*(--[^\s,)]+)/g)].map(([, one]) => one);
      if (!addresses.length && !variables.length) continue;
      const places = inside.filter((place) => !place.startsWith('@'));
      // "&:hover" is about the element of the rule around it.
      const selector = places.findLast((place) => !/^&(?![\w-]*[.#])/.test(place)) ?? places.at(-1);
      if (selector === undefined) continue; // Such as a font.
      for (const address of addresses) shows(rel, address);
      uses.push({ selector, name, isLarge: addresses.some((address) => !isSmall(rel, address)), variables });
    }
    const imports = [...css.matchAll(/@import\s{0,20}(?:url\(\s{0,20})?["']?([^"')\s;]{1,500})/gi)].map(([, address]) => address);
    return { uses, imports: imports.map((address) => fileAt(rel, address)).filter(Boolean) };
  };
  const sheetOf = (file) => {
    if (!sheets.has(file)) sheets.set(file, readSheet(file.rel, file.bytes.toString('utf8')));
    return sheets.get(file);
  };
  for (const file of files) if (/\.css$/i.test(file.rel)) sheetOf(file);

  const stylesOf = (rel, blocks, links) => {
    const own = blocks.map((css) => readSheet(rel, css));
    const linked = new Set(links.map((address) => fileAt(rel, address)).filter(Boolean));
    for (const { imports } of own) for (const file of imports) linked.add(file);
    // A Set gives also what is added while it is read.
    for (const file of linked) for (const one of sheetOf(file).imports) linked.add(one);
    const uses = [...own, ...[...linked].map(sheetOf)].flatMap((sheet) => sheet.uses);
    const isVariable = ({ name }) => name.startsWith('--');
    const large = new Set(uses.filter((use) => use.isLarge && isVariable(use)).map(({ name }) => name));
    const users = new Map(); // The variables that take their value from a variable.
    for (const { name, variables } of uses.filter(isVariable)) for (const one of variables) addTo(users, one, name);
    for (const name of large) for (const user of users.get(name) ?? []) large.add(user);
    const takesLarge = ({ isLarge, variables }) => isLarge || variables.some((name) => large.has(name));
    const [classes, ids, tags] = [new Set(), new Set(), new Set()];
    for (const selector of new Set(uses.filter((use) => !isVariable(use) && takesLarge(use)).map((use) => use.selector))) {
      const targets = targetsOf(selector);
      for (const name of targets.classes) classes.add(name);
      for (const name of targets.ids) ids.add(name);
      for (const name of targets.tags) tags.add(name);
    }
    return {
      /** Whether an element with these attributes gets a picture that is not small. */
      isBehind: (tag, attributes) => tags.has(tag) || tags.has('*') || (ids.size > 0 && ids.has(decodeEntities(attributes.get('id') ?? '')))
        || (classes.size > 0 && decodeEntities(attributes.get('class') ?? '').split(/\s+/).some((name) => classes.has(name)))
        || addressesIn(decodeEntities(attributes.get('style') ?? '')).some((address) => !isSmall(rel, address))
        || [...(attributes.get('style') ?? '').matchAll(/var\(\s*(--[^\s,)]+)/g)].some(([, name]) => large.has(name)),
    };
  };

  const scriptFiles = files.filter(({ rel }) => SCRIPT_FILE.test(rel));
  let [isNamedInFile, isOneLeft] = [null, null];
  const mayDraw = (rel, scripts, links) => {
    isOneLeft ??= files.some((file) => file.kind === 'picture' && !shown.has(file) && !isSmallFile(file));
    if (!isOneLeft) return false;
    if (scripts.some((script) => NAMES_PICTURE.test(script))) return true;
    // A script can load others, so all of them count.
    isNamedInFile ??= scriptFiles.some(({ bytes }) => NAMES_PICTURE.test(bytes.toString('utf8')));
    return isNamedInFile && links.some((address) => fileAt(rel, address));
  };
  return { isSmall, leadsToLarge, shows, isShown: (file) => shown.has(file), stylesOf, mayDraw };
}

module.exports = { addressesIn, createPictures, decodeAddress, resolveAddress, sizeOf };
