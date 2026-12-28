'use strict';

const fs = require('node:fs');
const { allNodes } = require('../lib/events.cjs');
const { canonicalJson, normalizeText } = require('../lib/hash.cjs');
const { holdsFile } = require('./shared.cjs');
const nodesSchema = require('../../schemas/nodes.schema.json');

const FIELDS = nodesSchema.properties.nodes.items.properties;

/** Only for comparing lines: a patch can show other spaces and line endings than the file has. */
const squeeze = (line) => line.replace(/\s+/g, '');

/** The content with a patch taken back, or null when the patch does not fit the content. */
function undoPatch(content, patch) {
  const lines = content.split(/\r?\n/);
  for (const { newStart, newLines, lines: changed } of [...patch].reverse()) {
    const ofSide = (sign) => changed.filter((line) => line[0] === ' ' || line[0] === sign).map((line) => line.slice(1));
    const start = newLines ? newStart - 1 : 0;
    const now = lines.slice(start, start + newLines);
    if (now.map(squeeze).join('\n') !== ofSide('+').map(squeeze).join('\n')) return null;
    lines.splice(start, newLines, ...ofSide('-'));
  }
  return lines.join('\n');
}

/** The content before the edit, or null when the tool response does not tell. */
function contentBefore(response, content) {
  if (typeof response?.originalFile === 'string') return response.originalFile;
  const patch = response?.structuredPatch;
  const isPatch = Array.isArray(patch) && patch.length > 0 && patch.every((part) => Array.isArray(part?.lines));
  return isPatch ? undoPatch(content, patch) : null;
}

/** The nodes in the text of an artifact file, or null when it is not one. */
function parseNodes(text) {
  try {
    const { nodes } = JSON.parse(text.replace(/^\uFEFF/, ''));
    return Array.isArray(nodes) ? nodes : null;
  } catch {
    return null;
  }
}

/** What approvals of a node are about, for comparing two versions of it. */
const contentOf = (item) => normalizeText(canonicalJson(
  Object.fromEntries(Object.entries(item ?? {}).filter(([name]) => !FIELDS[name]?.['x-ux-editorial']))));

/**
 * The nodes that an edit of this file changed, as {ID: own}. Null when it changed nothing at all. When
 * the content before is not known, all nodes of the file count as changed.
 */
function editedNodes(root, file, response) {
  const content = fs.readFileSync(file, 'utf8');
  const before = contentBefore(response, content);
  if (before !== null && normalizeText(before) === normalizeText(content)) return null;

  const old = before === null ? null : parseNodes(before);
  // A document, or a prototype with this file, is not in the old text and so always counts as changed.
  const isChanged = (node) => !old || contentOf(old.find((item) => item?.id === node.id)) !== contentOf(node.data);
  const nodes = allNodes(root).filter((node) => holdsFile(root, node, file) && isChanged(node));
  return Object.fromEntries(nodes.map(({ id, own }) => [id, own]));
}

module.exports = { editedNodes };
