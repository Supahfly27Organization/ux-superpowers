'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { hashProjectFile } = require('../lib/artifacts.cjs');
const { allNodes, readEvents } = require('../lib/events.cjs');
const { canonicalJson, normalizeText, sha256 } = require('../lib/hash.cjs');
const { fileKeys, pathKey } = require('../lib/paths.cjs');
const { validate } = require('../lib/schema.cjs');
const { holdsFile } = require('./shared.cjs');
const nodesSchema = require('../../schemas/nodes.schema.json');

const FIELDS = nodesSchema.properties.nodes.items.properties;

/** Only for comparing lines: a patch can show other spaces than the file has, such as two for a tab. */
const squeeze = (line) => line.replace(/\s+/g, '');

/** The content with a patch taken back, as {text, isExact}. Null when the patch does not fit the content. */
function undoPatch(content, patch) {
  const lines = content.split(/\r?\n/);
  let isExact = true;
  for (const { newStart, newLines, lines: changed } of [...patch].reverse()) {
    const ofSide = (sign) => changed.filter((line) => line[0] === ' ' || line[0] === sign).map((line) => line.slice(1));
    const start = newLines ? newStart - 1 : 0;
    const now = lines.slice(start, start + newLines).join('\n');
    const after = ofSide('+').join('\n');
    if (now.split('\n').map(squeeze).join('\n') !== after.split('\n').map(squeeze).join('\n')) return null;
    isExact &&= now === after;
    lines.splice(start, newLines, ...ofSide('-'));
  }
  return { text: lines.join('\n'), isExact };
}

/** The content before the edit, as {text, isExact}. Null when the tool response does not tell. */
function contentBefore(response, content) {
  if (typeof response?.originalFile === 'string') return { text: response.originalFile, isExact: true };
  const patch = response?.structuredPatch;
  const isPatch = Array.isArray(patch) && patch.length > 0 && patch.every((part) => Array.isArray(part?.lines));
  return isPatch ? undoPatch(content, patch) : null;
}

/** The nodes in the text of an artifact file, or null when it is not one or could not be used. */
function parseNodes(text) {
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    return validate(nodesSchema, data).length ? null : data.nodes;
  } catch {
    return null;
  }
}

/** The hash of a node, as artifacts.cjs computes it. `hashOf` gives the hash of a file. */
function hashNode(item, hashOf) {
  const content = Object.fromEntries(Object.entries(item).filter(([name]) => !FIELDS[name]?.['x-ux-editorial']));
  if (item.kind === 'PROTO') content.files = (item.files ?? []).map((rel) => [rel, hashOf(rel)]);
  return sha256(normalizeText(canonicalJson(content)));
}

/**
 * What the log lacks when the content before this edit is not what was logged last: somebody changed
 * the file unseen, for example through a shell. Null when nothing is missing or nothing can be told.
 */
function findUnseen(root, file, before, old, held) {
  const hash = sha256(normalizeText(before));
  const events = readEvents(root).reverse();
  const last = events.find(({ subject, data }) =>
    typeof subject === 'string' && typeof data?.sha256 === 'string' && pathKey(path.resolve(root, subject)) === pathKey(file));
  if (!last || last.data.sha256 === hash) return null;

  const hashOf = (rel) => (fileKeys(root, rel).includes(pathKey(file)) ? hash : hashProjectFile(root, rel));
  // A document, or a prototype with this file, is defined elsewhere.
  const elsewhere = held.filter(({ kind, file: rel }) => kind === 'DOC' || !fileKeys(root, rel).includes(pathKey(file)));
  const nodes = Object.fromEntries([
    ...elsewhere.map(({ id, kind, data }) => [id, kind === 'DOC' ? hash : hashNode(data, hashOf)]),
    ...(old ?? []).map((item) => [item.id, hashNode(item, hashOf)]),
  ].filter(([id, own]) => events.find(({ data }) => typeof data?.nodes?.[id] === 'string')?.data.nodes[id] !== own));
  return { sha256: hash, nodes };
}

/**
 * What an edit of this file did, as {nodes, unseen}. `nodes` holds the nodes that it changed as
 * {ID: own}, and is null when it changed nothing at all. When the content before is not known, or could
 * not be used, all nodes of the file count as changed. For `unseen` see findUnseen.
 */
function readEdit(root, file, response) {
  const bytes = fs.readFileSync(file);
  const content = bytes.toString('utf8');
  const before = contentBefore(response, content);
  const held = allNodes(root).filter((node) => holdsFile(root, node, file));
  const old = before && parseNodes(before.text);

  // The text of a file in another encoding does not give the hash of the file.
  const isComparable = before?.isExact && Buffer.from(content, 'utf8').equals(bytes) && !content.includes('\0');
  const unseen = isComparable ? findUnseen(root, file, before.text, old, held) : null;
  if (before && normalizeText(before.text) === normalizeText(content)) return { nodes: null, unseen };

  const keep = (rel) => rel; // Files of a prototype do not change with this edit.
  const isChanged = ({ id, data }) => {
    const item = old?.find((other) => other.id === id);
    return !item || hashNode(item, keep) !== hashNode(data, keep);
  };
  return { nodes: Object.fromEntries(held.filter(isChanged).map(({ id, own }) => [id, own])), unseen };
}

module.exports = { readEdit };
