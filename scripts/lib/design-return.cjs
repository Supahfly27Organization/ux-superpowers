'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { MAX_LISTED, MAX_NAME, matchArtboards, stored } = require('./design-match.cjs');
const { explainClash, explainName, findClashes, quoteName, storedName } = require('./design-names.cjs');
const { resolveAddress } = require('./design-pictures.cjs');
const { CHECKS, FIDELITIES, addNumbered, correctRevision, lowerFidelity, readRequest, readRevision, revisionNumbers, revisionsDir, withFidelity } = require('./design-store.cjs');
const { canonicalJson, hashBuffer } = require('./hash.cjs');
const { decodeEntities, readMarkup } = require('./html.cjs');
const { misuse, now, refusal } = require('./support.cjs');
const { cleanText } = require('./text.cjs');

// A design that comes back from outside. Everything in it is data: names are checked before they become a path, texts are only
// compared with the names that we asked for, and nothing is run. What a tool in the project would read or run by itself is stored under
// another name.

const MIB = 1024 * 1024;
/** `file` and `total` in bytes. A Git host refuses files of 100 MiB, and every clone carries each revision. */
const LIMITS = { files: 1000, file: 25 * MIB, total: 100 * MIB };
const MAX_PROBLEMS = 10;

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
const TEXTS = ['.css', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.mts', '.cts', '.json', '.md', '.mdx', '.markdown', '.txt', '.csv'];
const REST = ['.woff', '.woff2', '.ttf', '.otf', '.ico', '.bmp', '.mp4', '.webm'];
/** Installed packages and the history of a repository. Git cannot store the second. */
const NEVER_STORED = /^(?:node_modules|\.git|git~\d+|\.hg|\.svn)$/i;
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

/** The name has to work as it is, and as it is stored. */
const explainAll = (rel) => explainName(rel) ?? explainName(storedName(rel));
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
      else if (NEVER_STORED.test(name)) leftOut.push(rel);
      else if (!isFolder && !stat.isFile()) problems.push(`${quoteName(rel)} is neither a file nor a folder. Remove it`);
      else if (!isFolder && PACKED.includes(extensionOf(name))) problems.push(`${quoteName(rel)} is a packed file. Unpack it, take it out of the folder, then import the folder`);
      else if (!isFolder && !kindOf(name)) leftOut.push(rel);
      else {
        const reason = explainAll(rel);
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
  if (isPacked(bytes)) return `${name} is a packed file. Unpack it, take it out of the folder, then import the folder`;
  if (kind === 'page' && !bytes.toString('utf8').trim()) return `${name} is empty. Export it again`;
  if (kind !== 'picture') return null;
  if (!bytes.length) return `${name} is empty. Export it again`;
  const extension = extensionOf(rel);
  return PICTURES[extension](bytes) ? null : `${name} is no ${extension.slice(1).toUpperCase()}, whatever its name says. Export it again`;
}

/**
 * Reads a file or a folder that came back, each file once, as {name, files: [{rel, as, kind, bytes}], leftOut}. `as` is the path that a
 * file is stored under. What is stored later are these bytes. Throws with what to do when a part of it cannot be used: half a design would
 * look like a whole one.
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
        : explainAll(name) ?? (stat.size > limits.file ? `${quoteName(name)} is larger than ${inMib(limits.file)}. Export it with smaller pictures` : null);
      return { files: kindOf(name) && stat.isFile() ? [{ rel: name, file: top, stat }] : [], leftOut: [], problems: problem ? [problem] : [] };
    };
    const { files, leftOut, problems } = list();
    const clashes = findClashes(files.map(({ rel }) => rel)).map(explainClash);
    const found = [...problems, ...clashes];
    if (found.length) throw nothingStored(found.slice(0, MAX_PROBLEMS).join('. '));
    const read = files.map((file) => ({ rel: file.rel, as: storedName(file.rel), kind: kindOf(file.rel), bytes: readSteadily(file) }));
    const wrong = read.map(explainContent).filter(Boolean);
    if (wrong.length) throw nothingStored(wrong.slice(0, MAX_PROBLEMS).join('. '));
    // Nobody can open a page or a picture any more that got another name.
    for (const file of read) if (file.as !== file.rel && ['page', 'picture'].includes(file.kind)) file.kind = 'rest';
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

/** What the pages and styles load: places on the network, files that are not there, and files that are stored under another name. */
function findLoads(files) {
  const known = new Map(files.map(({ rel, as }) => [rel.normalize('NFC').toLowerCase(), as !== undefined && as !== rel]));
  const [outside, absent, renamed] = [new Set(), new Set(), new Set()];
  for (const file of files) {
    for (const address of addressesIn(file)) {
      const web = /^(?:https?:)?\/\/([^/?#\s]+)/i.exec(address);
      if (web) outside.add(cleanText(web[1].toLowerCase().replace(/^.*@/, ''), 100));
      const target = resolveAddress(file.rel, address);
      if (target === null) continue;
      const isRenamed = known.get(target.normalize('NFC').toLowerCase());
      if (isRenamed !== false) (isRenamed ? renamed : absent).add(cleanText(target, MAX_NAME));
    }
  }
  const [first, second, third] = [outside, absent, renamed].map((found) => [...found].sort().slice(0, MAX_LISTED));
  return { outside: first, absent: second, renamed: third };
}

// ---- Storing it

/**
 * The fidelity of each artboard and the lowest one of all, and the checks that stay open for the whole revision. For an artboard that is a
 * picture they stay open in any case. Nobody can see from the files whether they are the source, so the caller says it.
 */
function judgeFidelity(artboards, files, claimed) {
  const best = files.some(({ kind }) => kind === 'page') ? 'html' : 'image';
  if (claimed && claimed !== 'image' && best === 'image') throw nothingStored(`There are only pictures, so the fidelity cannot be ${claimed}. Leave out --fidelity`);
  const raise = (one) => (claimed === 'source' && one === 'html' ? 'source' : one);
  const raised = withFidelity(artboards, raise);
  const isMatched = raised.matched.length + raised.duplicate.length > 0;
  const found = [...raised.matched, ...raised.duplicate, ...raised.unknown].map(({ fidelity }) => fidelity).filter(Boolean);
  // A picture that nobody can tell the place of can be the design itself.
  const pictures = new Set(files.filter(({ kind }) => kind === 'picture').map(stored));
  const isUnclear = artboards.unknown.some(({ file }) => pictures.has(file));
  const open = isUnclear || !isMatched ? CHECKS : [];
  if (isUnclear) found.push('image');
  const fidelity = FIDELITIES.findLast((one) => found.includes(one)) ?? raise(best);
  const judged = { artboards: raised, fidelity, open };
  return claimed ? lowerFidelity(judged, claimed) : judged;
}

const identityOf = (list) => canonicalJson(list.map(({ path: file, sha256, original = null }) => [file, sha256, original]));

/** The revision with exactly these files, and those whose stored files were changed since. `isSame` says that such a one had these files. */
function findSame(root, slug, request, list) {
  const damaged = [];
  for (const number of revisionNumbers(root, slug, request)) {
    const { data, problems, corrected } = readRevision(root, slug, request, number);
    if (problems.length) damaged.push({ number, problems, corrected, isSame: identityOf(data.files) === identityOf(list) });
    else if (identityOf(data.files) === identityOf(list)) return { number, data, damaged };
  }
  return { number: null, data: null, damaged };
}

/** The files are stored already. A claim lower than what was recorded with them is added as a correction, and `isCorrected` is that claim. */
function keepSame(root, slug, request, { number, data, damaged }, claimed) {
  const lowered = claimed ? lowerFidelity(data, claimed) : data;
  const isCorrected = canonicalJson(lowered) !== canonicalJson(data);
  if (isCorrected) correctRevision(root, slug, request, number, claimed);
  return { number, damaged, isNew: false, isCorrected: isCorrected && claimed, data: lowered };
}

/** The revision that a place lies in, as {data, listed}, with its files as listFiles gives them. Throws when it is not whole any more. */
function openStored(root, slug, { request, number }, place) {
  const nothing = () => misuse(`There is nothing at ${quoteName(place, 300)}. Give the file or the folder of the design`);
  if (!revisionNumbers(root, slug, request).includes(number)) throw nothing();
  const { data, problems } = readRevision(root, slug, request, number);
  if (problems.length) throw nothingStored(problems.slice(0, MAX_PROBLEMS).join('. '));
  const listed = listFiles(path.join(revisionsDir(root, slug, request), String(number), 'files'), LIMITS).files;
  const known = new Set(data.files.map(({ path: file }) => file.normalize('NFC')));
  const added = listed.filter((file) => !known.has(stored(file).normalize('NFC')));
  if (added.length) {
    throw nothingStored(`${added.slice(0, MAX_PROBLEMS).map(({ rel }) => quoteName(rel)).join(', ')}: not part of revision ${number}, and somebody has put it there. `
      + 'Take it out. A new design is imported from a folder of its own');
  }
  if (!fs.existsSync(place)) throw nothing();
  return { data, listed };
}

/**
 * What storeReturn gives, for a place in a revision: the folder of its files, or one of them. It is read and never stored again. The
 * names that its files came with, and its correction, are only in the revision.
 */
function readStored(root, slug, revision, place, claimed) {
  const { data } = openStored(root, slug, revision, place);
  return keepSame(root, slug, revision.request, { number: revision.number, data, damaged: [] }, claimed);
}

/**
 * A stored revision like a design that has just come back, for another request: what readReturn gives, with the names that its files came
 * with, and with `limit`. That is the best fidelity that it may have, or null: somebody said that these files prove less than they seem to.
 */
function readForOther(root, slug, revision, place) {
  const { data, listed } = openStored(root, slug, revision, place);
  if (!revision.isWhole) {
    throw nothingStored(`This is only a part of revision ${revision.number} of design request ${revision.request}. For another request, give its whole folder files/`);
  }
  const places = new Map(listed.map((file) => [stored(file).normalize('NFC'), file]));
  const files = data.files.map(({ path: file, original }) => {
    const as = file.slice('files/'.length);
    const rel = original ?? as;
    const kind = kindOf(rel);
    return { rel, as, kind: as !== rel && ['page', 'picture'].includes(kind) ? 'rest' : kind, bytes: readSteadily(places.get(file.normalize('NFC'))) };
  });
  const bestOf = ({ fidelity, artboards: { matched, duplicate, unknown } }) => {
    const found = [fidelity, ...[...matched, ...duplicate, ...unknown].map((one) => one.fidelity)];
    return FIDELITIES.findIndex((one) => found.includes(one));
  };
  const best = bestOf(data);
  const seems = bestOf(judgeFidelity(matchArtboards(readRequest(root, slug, revision.request).data, files), files));
  return { name: data.source, files, leftOut: data.leftOut, link: data.link, limit: best > seems ? FIDELITIES[best] : null };
}

/** The one of two fidelities that proves less. Either can be missing. */
const lowest = (...list) => FIDELITIES.findLast((one) => list.includes(one));

/**
 * Stores what readReturn gave as the next revision of the request, unless a revision holds the same files. Gives {number, data, isNew,
 * damaged, isCorrected, kept}. `kept` is the damaged revision with the same files whose correction counts
 * for this one too. What is in the files is written as it came: their names have been checked, and nothing is run.
 */
function storeReturn(root, slug, { number: request, data: asked }, { name, files, leftOut, link: known, limit }, { fidelity: claimed, link = known } = {}) {
  const list = files.map((file) => ({ path: stored(file), sha256: hashBuffer(file.bytes), ...(file.as !== file.rel && { original: file.rel }) }));
  const found = judgeFidelity(matchArtboards(asked, files), files, claimed);
  const same = findSame(root, slug, request, list);
  if (same.data) return keepSame(root, slug, request, same, lowest(claimed, limit));
  const corrections = same.damaged.filter(({ isSame, corrected }) => isSame && corrected);
  const limits = [...corrections.map(({ corrected }) => corrected), ...(limit ? [limit] : [])];
  const judged = limits.reduce(lowerFidelity, found);
  const data = {
    schema: 'ux/design-revision@1', feature: slug, request, at: now(), source: cleanText(name, MAX_NAME), ...(link && { link }),
    fidelity: judged.fidelity, open: judged.open, files: list, artboards: judged.artboards,
    ...findLoads(files), leftOut: leftOut.slice(0, MAX_LISTED).map((rel) => cleanText(rel, MAX_NAME)),
  };
  let other = null;
  const number = addNumbered(root, revisionsDir(root, slug, request), (folder) => {
    other = findSame(root, slug, request, list); // Another import can have stored these files since.
    if (other.data) return other.number;
    for (const { as, bytes } of files) {
      const file = path.join(folder, 'files', as);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes);
    }
    fs.writeFileSync(path.join(folder, 'revision.json'), `${JSON.stringify(data, null, 2)}\n`);
    return null;
  });
  if (other.data) return keepSame(root, slug, request, other, lowest(claimed, limit));
  return { number, data, isNew: true, damaged: same.damaged, kept: corrections.at(-1)?.number };
}

/**
 * What changed since the revision before this one, by the hashes, or null for the first one. An artboard is in one list at most: `changed`
 * when a file of it has another hash, `added` when that revision did not have it, `apart` when it came in other files, so that nobody can
 * compare it. `files` are the other files with another hash, and `cameOrWent` those that only one of the two revisions has.
 */
function changedSinceRevision(root, slug, request, { number, data }) {
  const revision = revisionNumbers(root, slug, request).filter((one) => one < number).at(-1);
  if (revision === undefined) return null;
  const old = readRevision(root, slug, request, revision).data;
  const [before, after] = [old, data].map(({ files }) => new Map(files.map((file) => [file.path, file.sha256])));
  const [then, found] = [old, data].map(({ artboards: { matched, duplicate } }) => [...matched, ...duplicate]);
  const filesThen = new Map(then.map(({ name, files }) => [name, files]));
  const differs = (file) => before.has(file) && after.has(file) && before.get(file) !== after.get(file);
  const judgeOne = (files, earlier) => {
    if (!earlier) return 'added';
    if (files.some((file) => earlier.includes(file) && differs(file))) return 'changed';
    return files.length === earlier.length && files.every((file) => earlier.includes(file)) ? null : 'apart';
  };
  const lists = { changed: [], added: [], apart: [] };
  const told = new Set();
  for (const { name, files } of found) {
    const earlier = filesThen.get(name);
    const list = judgeOne(files, earlier);
    if (!list) continue;
    lists[list].push(name);
    for (const file of [...files, ...(earlier ?? []).filter((one) => !after.has(one))]) told.add(file);
  }
  const others = [...new Set([...before.keys(), ...after.keys()])].filter((file) => !told.has(file)).sort();
  return { revision, ...lists, files: others.filter(differs), cameOrWent: others.filter((file) => before.has(file) !== after.has(file)) };
}

module.exports = { LIMITS, changedSinceRevision, findLoads, readForOther, readReturn, readStored, storeReturn };
