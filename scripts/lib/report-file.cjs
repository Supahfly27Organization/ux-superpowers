'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { stripVTControlCharacters } = require('node:util');
const { resolveProjectFile } = require('./artifacts.cjs');
const { hashBuffer } = require('./hash.cjs');
const { refusal } = require('./support.cjs');
const { cleanText } = require('./text.cjs');

// What the verdicts from the reports of test tools have in common. A report comes from the project, so
// every value in it may be missing, of another type or made to mislead.

const MAX_MEGABYTES = 64;
/** How far the clock that wrote the report may be ahead of this one. */
const CLOCK_DIFFERENCE_MS = 5 * 60_000;
const RANKS = { fail: 0, blocked: 1, 'not-verified': 1, pass: 2 };

const list = (value) => (Array.isArray(value) ? value : []);
/** Text of the report for one line. It is cut first, because cleaning a very long text is slow. */
const show = (value, limit = 200) =>
  cleanText(stripVTControlCharacters(typeof value === 'string' ? value.slice(0, 4 * limit) : ''), limit);

/** Why a run that began at `start` says nothing about code that was last changed at `newestSource`. */
function findWrongTime(start, newestSource) {
  const wrong = [];
  const date = (time) => new Date(time).toISOString();
  if (start < newestSource) {
    wrong.push(`The report is from ${date(start)}, before the last change at ${date(newestSource)}: run the tests again`);
  }
  if (start > Date.now() + CLOCK_DIFFERENCE_MS) {
    wrong.push(`The report is from ${date(start)}, which is in the future: check the clock and run the tests again`);
  }
  return wrong;
}

/** The one of these files that was changed last, with the time. */
const findNewest = (root, files) =>
  [...new Set(files)].map((file) => ({ file, time: fs.statSync(path.join(root, file)).mtimeMs }))
    .reduce((a, b) => (b.time > a.time ? b : a));

const refuseReport = (rel, why) => refusal(`No evidence was recorded: the report ${rel} ${why}`);

/**
 * A report inside the project with the hash of exactly the content that was read. `isReport` tells whether
 * the content is of the right kind, and `hint` what to say if it is not.
 */
function readReport(root, rel, { isReport, hint }) {
  const file = resolveProjectFile(root, rel);
  let buffer;
  try {
    const stat = fs.statSync(file);
    if (stat.size > MAX_MEGABYTES * 1024 * 1024) {
      throw refuseReport(rel, `is larger than ${MAX_MEGABYTES} MB. Run only the tests of this feature`);
    }
    buffer = stat.isFile() ? fs.readFileSync(file) : null; // Reading a pipe would wait forever.
  } catch (error) {
    if (error.exitCode) throw error;
  }
  if (!buffer) throw refuseReport(rel, 'cannot be read in this project');
  let report;
  try {
    report = JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    // Handled below, like JSON of another kind.
  }
  if (!isReport(report)) throw refuseReport(rel, hint);
  return { report, sha256: hashBuffer(buffer) };
}

function assertSources(sources) {
  if (sources.length) return;
  throw refusal('No evidence was recorded: without a source file nobody can tell whether the report is about the current code. '
    + 'Name the code with --source <glob>');
}

/** The verdict to record. One that the caller gives may only be worse than the computed one: people see more than tests do. */
function settleVerdict({ given, computed, problems }) {
  if (RANKS[given] > RANKS[computed]) {
    throw refusal(`No evidence was recorded: --verdict "${given}" is better than what the report shows, which is "${computed}". `
      + `Give --verdict ${computed} to record that. ${problems.join('; ')}`);
  }
  return RANKS[given] < RANKS[computed] ? given : computed;
}

module.exports = { assertSources, findNewest, findWrongTime, list, readReport, refuseReport, settleVerdict, show };
