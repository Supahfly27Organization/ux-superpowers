'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { hashDefinition, hashNode, hashProjectFile, loadProject } = require('../lib/artifacts.cjs');
const { allNodes, readEvents, readLatestEdits } = require('../lib/events.cjs');
const { hashFile, hashLoosely, normalizeText, sha256 } = require('../lib/hash.cjs');
const { samePath } = require('../lib/paths.cjs');
const { validate } = require('../lib/schema.cjs');
const { nodesOfFile } = require('./shared.cjs');
const nodesSchema = require('../../schemas/nodes.schema.json');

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

/** The entry of the log for a version of a file. */
function describeVersion({ nodes, definitions, isUnreadable, ...hashes }) {
  return {
    ...hashes,
    ...(Object.keys(nodes).length && { nodes }),
    ...(Object.keys(definitions).length && { definitions }),
    ...(isUnreadable && { unreadable: true }),
  };
}

/**
 * The version before this edit, when it is not the one that was logged last: somebody changed the file
 * unseen, for example through a shell. Null when nothing is missing, when only the form changed, as
 * after a formatter, or when nothing can be told.
 */
function findUnseen(root, file, { text, isExact }, old, isArtifact) {
  const edits = readLatestEdits(root, file).reverse();
  const last = edits.find(({ data }) => typeof data?.sha256 === 'string');
  const hash = sha256(normalizeText(text));
  const loose = hashLoosely(Buffer.from(text, 'utf8'));
  // Without a loose hash, text that is not exact can differ from what was logged for no reason.
  if (!last || last.data.sha256 === hash || (!isExact && !last.data.loose)) return null;

  // Only for a file that could not be used when it was last logged, or whose nodes come from another one.
  const events = old?.length && !edits.some(({ data }) => data?.definitions) ? readEvents(root).reverse() : edits;
  const isOfFile = ({ subject }) => typeof subject === 'string' && samePath(path.resolve(root, subject), file);
  const known = events.find((event) => isOfFile(event) && event.data?.definitions)?.data.definitions;
  const ownOf = (item) => hashNode(item, (rel) => hashProjectFile(root, rel));
  const isDifferent = (item) => {
    if (known) return known[item.id] !== hashDefinition(item);
    return events.find(({ data }) => typeof data?.nodes?.[item.id] === 'string')?.data.nodes[item.id] !== ownOf(item);
  };
  const changed = (old ?? []).filter(isDifferent);
  const isUnreadable = isArtifact && !old; // One missing quote is enough, which the loose hash does not see.
  if (last.data.loose === loose && !changed.length && !isUnreadable) return null;
  return describeVersion({
    sha256: hash,
    loose,
    nodes: Object.fromEntries(changed.map((item) => [item.id, ownOf(item)])),
    definitions: Object.fromEntries((old ?? []).map((item) => [item.id, hashDefinition(item)])),
    isUnreadable,
  });
}

/** All nodes, or only those of the project when the features cannot be read: the edit still has to be logged. */
function knownNodes(root) {
  try {
    return allNodes(root);
  } catch (error) {
    if (!error.isUnreadable) throw error;
    return [...loadProject(root).nodes.values()];
  }
}

/**
 * What to log about an edit of this file, as {edit, unseen}. `edit` is null when it changed nothing at
 * all. When the content before is not known, or could not be used, all nodes of the file count as
 * changed. For `unseen` see findUnseen. `isArtifact` is true for a file that should hold nodes. With an
 * edit, `nodes` are those of the whole project, so that the caller does not read them again.
 */
function readEdit(root, file, { response, isArtifact }) {
  const bytes = fs.readFileSync(file);
  const content = bytes.toString('utf8');
  const before = contentBefore(response, content);
  const old = before && parseNodes(before.text);

  // The text of a file in another encoding does not give the hash of the file.
  const isText = Buffer.from(content, 'utf8').equals(bytes) && !content.includes('\0');
  const unseen = before && isText ? findUnseen(root, file, before, old, isArtifact) : null;
  if (before && normalizeText(before.text) === normalizeText(content)) return { edit: null, unseen };

  const parsed = isArtifact ? parseNodes(content) : [];
  const all = knownNodes(root);
  const held = nodesOfFile(root, all, file);
  const isChanged = ({ id, data }) => {
    const item = old?.find((other) => other.id === id);
    return !item || hashDefinition(item) !== hashDefinition(data);
  };
  const edit = describeVersion({
    sha256: hashFile(file),
    loose: hashLoosely(bytes) ?? undefined,
    nodes: Object.fromEntries(held.filter(isChanged).map(({ id, own }) => [id, own])),
    definitions: Object.fromEntries(held.filter(({ kind }) => kind !== 'DOC').map(({ id, data }) => [id, hashDefinition(data)])),
    // Also when its nodes are not known, because the folder around it cannot be listed.
    isUnreadable: !parsed || parsed.some(({ id }) => !held.some((node) => node.id === id)),
  });
  return { edit, unseen, nodes: all };
}

module.exports = { readEdit };
