'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { explainName, findClashes, quoteName } = require('./design-names.cjs');
const { addNumbered, readRevision, revisionNumbers, revisionsDir } = require('./design-store.cjs');
const { canonicalJson, hashBuffer } = require('./hash.cjs');
const { decodeEntities, readMarkup } = require('./html.cjs');
const { misuse, now, refusal } = require('./support.cjs');
const { cleanText } = require('./text.cjs');

// A design that comes back from outside. Everything in it is data: names are checked before they become a path, texts are only
// compared with the names that we asked for, and nothing is run.

const MIB = 1024 * 1024;
/** `file` and `total` in bytes. A Git host refuses files of 100 MiB, and every clone carries each revision. */
const LIMITS = { files: 1000, file: 25 * MIB, total: 100 * MIB };
const MAX_PROBLEMS = 10;
const MAX_LISTED = 200;

const startsWith = (...bytes) => (buf) => bytes.every((byte, i) => buf[i] === byte);
const isWebp = (buf) => buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP';
const isPacked = startsWith(0x50, 0x4b, 0x03, 0x04);
const PACKED = ['.zip', '.rar', '.7z', '.tar', '.gz', '.tgz', '.bz2', '.xz'];
const PAGES = ['.html', '.htm'];
/** Pictures, each with a test whether a file is what its name says. */
const PICTURES = {
  '.png': startsWith(0x89, 0x50, 0x4e, 0x47), '.jpg': startsWith(0xff, 0xd8, 0xff), '.jpeg': startsWith(0xff, 0xd8, 0xff),
  '.gif': startsWith(0x47, 0x49, 0x46, 0x38), '.webp': isWebp, '.pdf': startsWith(0x25, 0x50, 0x44, 0x46),
  '.svg': (buf) => /<svg[\s>]/i.test(buf.toString('utf8')), '.avif': (buf) => buf.toString('latin1', 4, 8) === 'ftyp',
};
/** Files whose text can name others. */
const TEXTS = ['.css', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.json', '.md', '.txt', '.csv'];
const REST = ['.woff', '.woff2', '.ttf', '.otf', '.ico', '.bmp', '.mp4', '.webm'];
/** Made by the system, not by a person. Nobody has to hear about them. */
const SYSTEM_FILES = /^(?:\.DS_Store|\._.*|__MACOSX|Thumbs\.db|desktop\.ini|\.localized)$/i;

const extensionOf = (name) => path.posix.extname(name).toLowerCase();
function kindOf(name) {
  const extension = extensionOf(name);
  if (PAGES.includes(extension)) return 'page';
  if (Object.hasOwn(PICTURES, extension)) return 'picture';
  if (TEXTS.includes(extension)) return 'text';
  return REST.includes(extension) ? 'rest' : null;
}

// ---- Reading what came back

const changed = () => refusal('Nothing was stored: the design changed while it was read. Wait until all of it is there, then import it again');
const nothingStored = (reason) => refusal(`Nothing was stored. ${reason}`);
const inMib = (bytes) => `${Math.round((bytes / MIB) * 10) / 10} MiB`;
const markOf = ({ size, mtimeNs, ino }) => `${size} ${mtimeNs} ${ino}`;

/** The files below `top`, as {files: [{rel, file, stat}], leftOut, problems}. Links are not followed. */
function listFiles(top, limits) {
  const [files, leftOut, problems] = [[], [], []];
  let total = 0n;
  const walk = (folder) => {
    const names = fs.readdirSync(path.join(top, folder), { withFileTypes: true }).map(({ name }) => name).sort();
    for (const name of names) {
      if (SYSTEM_FILES.test(name)) continue;
      const rel = folder ? `${folder}/${name}` : name;
      const file = path.join(top, rel);
      const stat = fs.lstatSync(file, { bigint: true });
      const isFolder = stat.isDirectory();
      if (stat.isSymbolicLink()) problems.push(`${quoteName(rel)} is a link. Put the file itself there`);
      else if (name.startsWith('.') || name === 'node_modules') leftOut.push(rel);
      else if (!isFolder && !stat.isFile()) problems.push(`${quoteName(rel)} is neither a file nor a folder. Remove it`);
      else if (!isFolder && PACKED.includes(extensionOf(name))) problems.push(`${quoteName(rel)} is a packed file. Unpack it, then import the folder`);
      else if (!isFolder && !kindOf(name)) leftOut.push(rel);
      else {
        const reason = explainName(rel);
        if (reason) problems.push(reason);
        else if (isFolder) walk(rel);
        else {
          if (stat.size > limits.file) problems.push(`${quoteName(rel)} is larger than ${inMib(limits.file)}. Export it with smaller pictures`);
          total += stat.size;
          files.push({ rel, file, stat });
        }
      }
      if (files.length > limits.files) throw nothingStored(`There are more than ${limits.files} files. Import only the folder of the design`);
      if (problems.length >= MAX_PROBLEMS) return;
    }
  };
  walk('');
  if (total > limits.total) problems.push(`The files have more than ${inMib(limits.total)} together. Leave out what is no part of the design`);
  return { files, leftOut, problems };
}

/** The bytes of a file. Throws when it is not any more the file that was listed, or changes on the way. */
function readSteadily({ file, stat }) {
  const handle = fs.openSync(file, 'r');
  try {
    if (markOf(fs.fstatSync(handle, { bigint: true })) !== markOf(stat)) throw changed();
    const size = Number(stat.size);
    const bytes = Buffer.alloc(size + 1); // One more, to see whether it has grown.
    let length = 0;
    for (;;) {
      const read = fs.readSync(handle, bytes, length, bytes.length - length, null);
      length += read;
      if (!read || length === bytes.length) break;
    }
    if (length !== size || markOf(fs.fstatSync(handle, { bigint: true })) !== markOf(stat)) throw changed();
    return bytes.subarray(0, size);
  } finally {
    fs.closeSync(handle);
  }
}

/** Why the content of a file cannot be used, or null. */
function explainContent({ rel, kind, bytes }) {
  const name = quoteName(rel);
  if (isPacked(bytes)) return `${name} is a packed file. Unpack it, then import the folder`;
  if (kind === 'page' && !bytes.toString('utf8').trim()) return `${name} is empty. Export it again`;
  if (kind !== 'picture') return null;
  if (!bytes.length) return `${name} is empty. Export it again`;
  const extension = extensionOf(rel);
  return PICTURES[extension](bytes) ? null : `${name} is no ${extension.slice(1).toUpperCase()}, whatever its name says. Export it again`;
}

/**
 * Reads a file or a folder that came back, each file once, as {name, files: [{rel, kind, bytes}], leftOut}. What is stored later are
 * these bytes. Throws with what to do when a part of it cannot be used: half a design would look like a whole one.
 */
function readReturn(source, { limits = LIMITS } = {}) {
  let [top, list] = [null, null];
  try {
    top = fs.realpathSync.native(source);
    const isFolder = fs.statSync(top).isDirectory();
    const name = path.basename(top);
    // One file is read like a folder with nothing else in it.
    list = isFolder ? () => listFiles(top, limits) : () => {
      const stat = fs.lstatSync(top, { bigint: true });
      const problem = PACKED.includes(extensionOf(name)) ? `${quoteName(name)} is a packed file. Unpack it, then import the folder`
        : explainName(name) ?? (stat.size > limits.file ? `${quoteName(name)} is larger than ${inMib(limits.file)}. Export it with smaller pictures` : null);
      return { files: kindOf(name) && stat.isFile() ? [{ rel: name, file: top, stat }] : [], leftOut: [], problems: problem ? [problem] : [] };
    };
    const { files, leftOut, problems } = list();
    const clashes = findClashes(files.map(({ rel }) => rel)).map(([a, b]) =>
      `${quoteName(a)} and ${quoteName(b)} differ only in upper and lower case or in the form of an accent. On Windows and macOS one of them would be lost. Rename one`);
    const found = [...problems, ...clashes];
    if (found.length) throw nothingStored(found.slice(0, MAX_PROBLEMS).join('. '));
    const read = files.map((file) => ({ rel: file.rel, kind: kindOf(file.rel), bytes: readSteadily(file) }));
    const wrong = read.map(explainContent).filter(Boolean);
    if (wrong.length) throw nothingStored(wrong.slice(0, MAX_PROBLEMS).join('. '));
    if (!read.some(({ kind }) => ['page', 'picture'].includes(kind))) {
      throw nothingStored(`There is no page and no picture in ${quoteName(name)}. It reads HTML, PNG, JPEG, WebP, GIF, AVIF, SVG and PDF`);
    }
    // A download or an unpacking that goes on would leave half a design.
    const marks = (listed) => listed.map(({ rel, stat }) => `${rel} ${markOf(stat)}`).join('\n');
    if (marks(list().files) !== marks(files)) throw changed();
    return { name, files: read, leftOut };
  } catch (error) {
    if (error.exitCode) throw error;
    if (top === null && error.code === 'ENOENT') throw misuse(`There is nothing at ${quoteName(source, 300)}. Give the file or the folder of the design`);
    if (error.code === 'ENOENT') throw changed();
    if (!error.syscall) throw error;
    throw misuse(`Nothing was stored. A file of the design cannot be read (${error.code}). Close the program that uses it and check its access rights`);
  }
}

// ---- Which artboard is which

/** A name without what an export changes in it: case, and the characters between the words. */
const keyOf = (text) => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
/** What exports and computers add at the end of a name: "copy", a number, the scale, a second ending. */
const ADDED = /-(?:copy|dc|\d{1,3}x?)$/;

/** The artboard that a file is named after, or undefined. Something may stand before the name, such as a title. */
function findByFile(name, names) {
  let key = keyOf(name);
  for (;;) {
    let best;
    for (const [one, artboard] of names) {
      if ((key === one || key.endsWith(`-${one}`)) && one.length > (best?.length ?? 0)) best = { length: one.length, artboard };
    }
    if (best) return best.artboard;
    const shorter = key.replace(ADDED, '');
    if (shorter === key) return undefined;
    key = shorter;
  }
}

function artboardOfFile(rel, kind, names) {
  const parts = rel.split('/');
  const base = path.posix.basename(parts.pop(), path.posix.extname(rel));
  const found = findByFile(base, names);
  if (found || kind !== 'page' || keyOf(base) !== 'index') return found;
  // One folder for each artboard, with a page in it.
  return parts.reverse().map((part) => findByFile(part, names)).find(Boolean);
}

/** Tags that only lead to an artboard or choose one. */
const POINTERS = ['a', 'button', 'option', 'label', 'link', 'meta', 'input'];
const VOID = ['link', 'meta', 'input'];
const NAMING = /^(?:id|name|title|aria-label|data-.+)$/;
const MAX_NAME = 200;
/** What looks like one of our names but was not asked for, such as one with a mistake in it. */
const LIKE_OURS = /^SCR-[a-z0-9-]{1,100}-[a-z2-7]{4}(?:--[a-z-]{1,40}--[a-z]{1,20}|[\s_-]{1,3}[a-z-]{1,40}[\s_-]{1,3}(?:narrow|medium|wide))$/i;
/** A whole value or a whole text in a script. The quotation marks in it can be escaped. */
const IN_SCRIPT = /(?<=["'`>])\s{0,20}(SCR-[a-z0-9 _-]{6,160})\s{0,20}(?=\\?["'`<])/gi;

/** The artboards that a page names, as {found: Map(name to how often it is there), unknown: Set}. */
function readPage(html, names) {
  const places = new Map(); // How often each name is there, for each place where names can be.
  const unknown = new Set();
  const [scripts, open] = [new Set(), []];
  const note = (place, value) => {
    if (value.length > MAX_NAME) return;
    const text = decodeEntities(value).trim();
    const name = names.get(keyOf(text));
    if (!name) {
      if (text && unknown.size < MAX_LISTED && (place === 'data-artboard' || LIKE_OURS.test(text))) unknown.add(text);
      return;
    }
    if (!places.has(name)) places.set(name, new Map());
    places.get(name).set(place, (places.get(name).get(place) ?? 0) + 1);
  };
  for (const part of readMarkup(html)) {
    if (part.type === 'start') {
      const isPointer = POINTERS.includes(part.name);
      if (isPointer && !VOID.includes(part.name)) open.push(part.name);
      if (!isPointer) for (const [name, value] of part.attributes) if (NAMING.test(name)) note(name, value);
    } else if (part.type === 'end') {
      const last = open.lastIndexOf(part.name);
      if (last >= 0) open.length = last;
    } else if (part.type === 'text' || part.name === 'title') {
      if (!open.length) note('text', part.text);
    } else if (part.name === 'script') {
      for (const [, value] of part.text.matchAll(IN_SCRIPT)) if (names.has(keyOf(value))) scripts.add(names.get(keyOf(value)));
    }
  }
  const found = new Map([...places].map(([name, counts]) => [name, Math.max(...counts.values())]));
  for (const name of scripts) if (!found.has(name)) found.set(name, 1);
  return { found, unknown };
}

const ASSET_NAME = /[^"'`()<>\\/=,|?#\r\n]{1,150}\.(?:png|jpe?g|gif|webp|avif|svg|pdf)(?![\w-])/gi;
function decodeAddress(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // A "%" that starts no character.
  }
}
/** Content that stands in the page itself. It can be most of an export, and names no file. */
const EMBEDDED = /data:[\w/+.-]{1,60};base64,[\w+/=%-]*/gi;
const baseKey = (text) => decodeAddress(text).trim().normalize('NFC').toLowerCase();

/** The names of the pictures that the pages, styles and scripts use. */
function usedPictures(files) {
  const used = new Set();
  for (const { kind, bytes } of files) {
    if (!['page', 'text'].includes(kind)) continue;
    for (const [name] of bytes.toString('utf8').replace(EMBEDDED, '').matchAll(ASSET_NAME)) used.add(baseKey(name));
  }
  return used;
}

const stored = (rel) => `files/${rel}`;

/**
 * Compares what came back with the artboards that were asked for: {matched, missing, duplicate, unknown}. Two pages or two pictures of
 * one artboard are a duplicate, a page and its picture are not. It goes by the names alone.
 */
function matchArtboards({ artboards }, files) {
  const names = new Map(artboards.map(({ name }) => [keyOf(name), name]));
  const hits = new Map();
  const unknown = [];
  const used = usedPictures(files);
  const add = (name, kind, rel, count) => {
    if (!hits.has(name)) hits.set(name, { page: 0, picture: 0, files: [] });
    hits.get(name)[kind] += count;
    hits.get(name).files.push(stored(rel));
  };
  for (const { rel, kind, bytes } of files) {
    if (!['page', 'picture'].includes(kind)) continue;
    const own = artboardOfFile(rel, kind, names);
    if (own) {
      add(own, kind, rel, 1);
      continue;
    }
    if (kind === 'picture') {
      if (!used.has(baseKey(path.posix.basename(rel)))) unknown.push({ file: stored(rel) });
      continue;
    }
    const inside = readPage(bytes.toString('utf8'), names);
    for (const [name, count] of inside.found) add(name, kind, rel, count);
    for (const name of inside.unknown) unknown.push({ file: stored(rel), name: cleanText(name, MAX_NAME) });
    if (!inside.found.size && !inside.unknown.size) unknown.push({ file: stored(rel) });
  }
  const result = { matched: [], missing: [], duplicate: [], unknown };
  for (const { name } of artboards) {
    const hit = hits.get(name);
    if (!hit) result.missing.push(name);
    else result[hit.page > 1 || hit.picture > 1 ? 'duplicate' : 'matched'].push({ name, files: hit.files, fidelity: hit.page ? 'html' : 'image' });
  }
  return result;
}

// ---- What the pages load

const LOADING = {
  script: ['src'], img: ['src'], iframe: ['src'], source: ['src'], video: ['src', 'poster'], audio: ['src'], embed: ['src'], object: ['data'],
  link: ['href'], image: ['href', 'xlink:href'],
};
const LOADED_LINKS = /^(?:stylesheet|icon|preload|modulepreload|shortcut icon|apple-touch-icon|manifest)$/i;
const IN_STYLE = /url\(\s{0,20}["']?([^"')\s]{1,500})|@import\s{1,20}["']([^"']{1,500})/gi;

function* addressesIn({ rel, kind, bytes }) {
  const text = bytes.toString('utf8');
  const inStyle = (css) => [...css.matchAll(IN_STYLE)].map((found) => found[1] ?? found[2]);
  if (extensionOf(rel) === '.css') yield* inStyle(text);
  if (kind !== 'page') return;
  for (const part of readMarkup(text)) {
    if (part.type === 'raw' && part.name === 'style') yield* inStyle(part.text);
    if (part.type !== 'start') continue;
    if (part.attributes.has('style')) yield* inStyle(decodeEntities(part.attributes.get('style')));
    if (part.name === 'link' && !LOADED_LINKS.test(part.attributes.get('rel')?.trim() ?? '')) continue;
    for (const name of LOADING[part.name] ?? []) if (part.attributes.has(name)) yield decodeEntities(part.attributes.get(name)).trim();
    // Only whole addresses: a picture that stands in the list itself has commas too.
    yield* (part.attributes.get('srcset') ?? '').split(',').map((one) => one.trim().split(/\s/)[0]).filter((one) => /^(?:https?:)?\/\//i.test(one));
  }
}

/** What the pages and styles load from the network, and the files that they name and that are not there. */
function findLoads(files) {
  const known = new Set(files.map(({ rel }) => rel.normalize('NFC').toLowerCase()));
  const [outside, absent] = [new Set(), new Set()];
  for (const file of files) {
    for (const address of addressesIn(file)) {
      const web = /^(?:https?:)?\/\/([^/?#\s]+)/i.exec(address);
      if (web) outside.add(cleanText(web[1].toLowerCase().replace(/^.*@/, ''), 100));
      const place = address.replace(/[?#].*$/s, '');
      if (web || !place || /^[a-z][a-z\d+.-]*:/i.test(place)) continue;
      const target = path.posix.join(path.posix.dirname(file.rel), decodeAddress(place)).replace(/^\//, '');
      if (!known.has(target.normalize('NFC').toLowerCase())) absent.add(cleanText(target, MAX_NAME));
    }
  }
  return { outside: [...outside].sort().slice(0, MAX_LISTED), absent: [...absent].sort().slice(0, MAX_LISTED) };
}

// ---- Storing it

const FIDELITIES = ['source', 'html', 'image'];
const OPEN_WITH_PICTURES = ['tokens', 'semantics', 'interaction'];

/** The fidelity of each artboard and of the whole. Nobody can see from the files whether they are the source, so the caller says it. */
function judgeFidelity(artboards, files, claimed) {
  const best = files.some(({ kind }) => kind === 'page') ? 'html' : 'image';
  if (claimed && claimed !== 'image' && best === 'image') throw nothingStored(`There are only pictures, so the fidelity cannot be ${claimed}. Leave out --fidelity`);
  const lower = (one) => (claimed && (claimed === 'source' ? one === 'html' : FIDELITIES.indexOf(claimed) > FIDELITIES.indexOf(one)) ? claimed : one);
  const [matched, duplicate] = [artboards.matched, artboards.duplicate].map((list) => list.map((one) => ({ ...one, fidelity: lower(one.fidelity) })));
  const lowest = FIDELITIES.findLast((one) => [...matched, ...duplicate].some(({ fidelity }) => fidelity === one)) ?? lower(best);
  return { artboards: { ...artboards, matched, duplicate }, fidelity: lowest };
}

const identityOf = (list) => canonicalJson(list.map(({ path: file, sha256 }) => [file, sha256]));

/** The revision with exactly these files, and those whose stored files were changed since. */
function findSame(root, slug, request, list) {
  const damaged = [];
  for (const number of revisionNumbers(root, slug, request)) {
    const { data, problems } = readRevision(root, slug, request, number);
    if (problems.length) damaged.push({ number, problems });
    else if (identityOf(data.files) === identityOf(list)) return { number, data, damaged };
  }
  return { number: null, data: null, damaged };
}

/**
 * Stores what readReturn gave as the next revision of the request, unless a revision holds the same files. Gives {number, data, isNew,
 * damaged}. The files are written as they came: their names have been checked, and nothing in them is changed or run.
 */
function storeReturn(root, slug, { number: request, data: asked }, { name, files, leftOut }, { fidelity: claimed, link } = {}) {
  const list = files.map(({ rel, bytes }) => ({ path: stored(rel), sha256: hashBuffer(bytes) }));
  const judged = judgeFidelity(matchArtboards(asked, files), files, claimed);
  const same = findSame(root, slug, request, list);
  if (same.data) return { ...same, isNew: false };
  const data = {
    schema: 'ux/design-revision@1', feature: slug, request, at: now(), source: cleanText(name, MAX_NAME), ...(link && { link }),
    fidelity: judged.fidelity, open: judged.fidelity === 'image' ? OPEN_WITH_PICTURES : [], files: list, artboards: judged.artboards,
    ...findLoads(files), leftOut: leftOut.slice(0, MAX_LISTED).map((rel) => cleanText(rel, MAX_NAME)),
  };
  let other = null;
  const number = addNumbered(root, revisionsDir(root, slug, request), (folder) => {
    other = findSame(root, slug, request, list); // Another import can have stored these files since.
    if (other.data) return other.number;
    for (const { rel, bytes } of files) {
      const file = path.join(folder, 'files', rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes);
    }
    fs.writeFileSync(path.join(folder, 'revision.json'), `${JSON.stringify(data, null, 2)}\n`);
    return null;
  });
  if (other.data) return { ...other, isNew: false };
  return { number, data, isNew: true, damaged: same.damaged };
}

module.exports = { FIDELITIES, LIMITS, explainName, findLoads, matchArtboards, readReturn, storeReturn };
