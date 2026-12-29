'use strict';

const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ensureLocal } = require('./events.cjs');
const { sha256 } = require('./hash.cjs');
const { layout, pathKey } = require('./paths.cjs');

// What hooks remember about one session: one note per line, only ever appended. Hooks of a session
// can run at the same time, and rewriting a file would lose what the other one has just written.

const fileOf = (root, sessionId) =>
  path.join(layout(root).sessions, `${String(sessionId).replace(/[^\w-]/g, '_').slice(0, 100)}.jsonl`);

function readNotes(root, sessionId) {
  let text;
  try {
    text = fs.readFileSync(fileOf(root, sessionId), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  return text.split('\n').flatMap((line) => {
    try {
      const { note, by } = JSON.parse(line);
      return [{ note, by }];
    } catch {
      return []; // An empty or torn line.
    }
  });
}

/**
 * Takes one of `limit` turns for this note in this session. False when they are used up. The place
 * of the own line in the file decides, so hooks that run at the same time never share a turn.
 */
function takeTurn(root, sessionId, note, limit = 1) {
  const taken = () => readNotes(root, sessionId).filter((entry) => entry.note === note);
  if (taken().length >= limit) return false;
  const by = randomUUID();
  const file = fileOf(root, sessionId);
  ensureLocal(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `\n${JSON.stringify({ note, by })}\n`);
  const place = taken().findIndex((entry) => entry.by === by);
  return place >= 0 && place < limit;
}

/**
 * True when this note was not given in this session yet, and also when that cannot be told: a note that
 * comes twice is better than one that never comes. Not for something that has to end, such as a refusal to stop.
 */
function isFirst(root, sessionId, note) {
  try {
    return takeTurn(root, sessionId, note);
  } catch {
    return true;
  }
}

/** The same for a note about one file, in all sessions of the project together. Each file has its own few notes. */
const isFirstForFile = (root, file, note) => isFirst(root, `file-${sha256(pathKey(file)).slice(0, 32)}`, note);

const hasNote = (root, sessionId, note) => readNotes(root, sessionId).some((entry) => entry.note === note);

module.exports = { hasNote, isFirst, isFirstForFile, takeTurn };
