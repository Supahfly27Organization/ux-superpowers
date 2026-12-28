'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { hashProjectFile, loadFeature } = require('../lib/artifacts.cjs');
const { agentKey, authorship } = require('../lib/events.cjs');
const { EVIDENCE_COVERS, VERIFIED_CHECKS, nodesForCheck } = require('../lib/gates.cjs');
const { matchGlob, toRel, uxCommand } = require('../lib/paths.cjs');
const { assertOneOf, bullets, isBlank, misuse, now, readFeature, refusal, saveRecord } = require('../lib/support.cjs');
const { cleanText } = require('../lib/text.cjs');
const { describeRerun, judgeReportFile } = require('../lib/web-report.cjs');
const evidenceSchema = require('../../schemas/evidence.schema.json');

/** The one check that the author of the work may run. */
const SELF_CHECK = 'engineering-tests';
/** The tools whose report gives the verdict, and the check that each of them is for. */
const TOOL_CHECKS = { playwright: 'ux-verification' };
/** Folders that a wildcard in --source does not enter. */
const SKIPPED_FOLDERS = new Set(['.git', '.ux-superpowers', 'node_modules']);

/** The files below the root that match, as they are spelled on disk. Leading folders without a wildcard are not searched. */
function findFiles(root, glob) {
  const parts = glob.replace(/^\.\//, '').replace(/\/$/, '/**').split('/');
  const wild = parts.findIndex((part) => /[*?]/.test(part));
  const fixed = wild < 0 ? parts.length - 1 : wild;
  const isDeep = parts.some((part) => part.includes('**'));
  const found = [];
  const walk = (folder, depth) => {
    for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
      const rel = folder ? `${folder}/${entry.name}` : entry.name;
      const isLink = entry.isSymbolicLink();
      const target = isLink ? fs.statSync(path.join(root, rel), { throwIfNoEntry: false }) : entry;
      if (target?.isFile() && matchGlob(rel, glob)) found.push(rel);
      if (!target?.isDirectory()) continue;
      const isOnPath = depth < fixed
        ? matchGlob(rel, parts.slice(0, depth + 1).join('/'))
        // Links are not followed here, because they can lead back to a folder above.
        : !isLink && !SKIPPED_FOLDERS.has(entry.name) && (isDeep || depth < parts.length - 1);
      if (isOnPath) walk(rel, depth + 1);
    }
  };
  walk('', 0);
  return found;
}

/** Project-relative with forward slashes, whichever way a path or glob was typed. */
function toGlob(root, typed) {
  if (path.isAbsolute(typed)) return toRel(root, typed);
  return typed.split(path.sep).join('/');
}

/** The hash of every source: the files named by --source and, for checks about code, the component files. */
function collectSources(root, check, nodes, globs) {
  const files = new Set();
  for (const typed of globs) {
    const matches = findFiles(root, toGlob(root, typed));
    if (!matches.length) throw refusal(`No evidence was recorded: --source ${typed} matches no file below ${root}`);
    for (const file of matches) files.add(file);
  }
  const isComponent = ({ kind, scope }) => kind === 'PCMP' && scope === 'feature';
  for (const { id, file: listedIn, data } of VERIFIED_CHECKS.includes(check) ? nodes.filter(isComponent) : []) {
    for (const file of data.files ?? []) {
      if (!hashProjectFile(root, file)) {
        throw refusal(`No evidence was recorded: ${id} in ${listedIn} lists ${file}, which cannot be read in this project. `
          + 'Correct the list');
      }
      files.add(file);
    }
  }
  return Object.fromEntries([...files].sort().map((file) => {
    const hash = hashProjectFile(root, file);
    if (!hash) throw refusal(`No evidence was recorded: ${file} cannot be read`);
    return [file, hash];
  }));
}

/**
 * Whether the reviewer is someone other than the authors. Throws when the reviewer is one of them.
 * An ID that the log does not know may be a mistyped or invented one, so it proves nothing.
 */
function checkIndependence(root, id, covers, sources) {
  const { authors, unknown, agents } = authorship(root, covers, Object.keys(sources));
  const key = agentKey(id);
  if (key && authors.some((author) => agentKey(author) === key)) {
    throw refusal(`No evidence was recorded: ${id} wrote part of what this review covers. Let another agent review it, `
      + 'and pass the ID of that agent: --by <role>:<agent-id>');
  }
  let reason;
  if (!key) reason = '--by has no agent ID';
  else if (!agents.has(key)) reason = `the event log has no agent ${cleanText(id)}`;
  else if (unknown.length) {
    const more = unknown.length > 3 ? ` and ${unknown.length - 3} more` : '';
    reason = `some of the content was edited without a logged author: ${cleanText(unknown.slice(0, 3).join(', '))}${more}`;
  }
  return reason ? { independence: 'unverified', reason } : { independence: 'verified' };
}

function recordEvidence({ root, args: [slug, check], options: { verdict: given, source = [], report, tool, by } }) {
  assertOneOf('The check', check, Object.keys(EVIDENCE_COVERS));
  if (tool !== undefined) {
    assertOneOf('--tool', tool, Object.keys(TOOL_CHECKS));
    if (check !== TOOL_CHECKS[tool]) throw misuse(`--tool ${tool} gives the verdict of ${TOOL_CHECKS[tool]}, not of ${check}`);
  }
  if (tool === undefined || given !== undefined) assertOneOf('--verdict', given, evidenceSchema.properties.verdict.enum);
  const [role, id = ''] = by.trim().split(/:(.*)/s).map((part) => part.trim());
  if (isBlank(role)) throw misuse('--by has no role. Use --by <role>:<agent-id>');
  readFeature(root, slug);
  const loaded = loadFeature(root, slug);
  if (loaded.invalid.length) {
    const problems = loaded.invalid.map(({ file, message }) => `${file}: ${message}`);
    throw misuse(`No evidence was recorded, because it is not clear what it would cover. Repair ${problems.join('; ')}`);
  }

  const nodes = [...loaded.nodes.values()];
  const covers = Object.fromEntries(nodesForCheck(check, nodes).map((node) => [node.id, node.own]));
  const sources = collectSources(root, check, nodes, source);
  if (!Object.keys(covers).length && !Object.keys(sources).length) {
    throw refusal(`No evidence was recorded: ${slug} has nothing that ${check} covers. `
      + 'Name the checked files with --source <glob>');
  }
  const file = report === undefined ? undefined : toGlob(root, report);
  const required = nodes.filter(({ kind, scope }) => kind === 'AC' && scope === 'feature').map(({ id }) => id);
  const judged = tool && judgeReportFile(root, file, { required, sources: Object.keys(sources), given });
  const verdict = judged?.verdict ?? given;
  const record = {
    schema: 'ux/evidence@1', check, feature: slug, verdict, covers, sources, producer: { type: 'agent', id, role }, at: now(),
  };
  if (report !== undefined) {
    const sha256 = judged?.sha256 ?? hashProjectFile(root, file);
    if (!sha256) throw refusal(`No evidence was recorded: the report ${report} cannot be read in this project`);
    record.report = { path: file, sha256 };
  }
  const lines = [`Recorded ${check} for ${slug}: ${verdict}`];
  if (judged) {
    record.tool = tool;
    if (verdict !== judged.computed) lines.push(`The report alone gives ${judged.computed}. The worse verdict of --verdict counts`);
    lines.push(...bullets(judged.problems));
  }
  if (check !== SELF_CHECK) {
    const { independence, reason } = checkIndependence(root, id, covers, sources);
    record.details = { ...judged?.details, independence, ...(reason && { reason }) };
    lines.push(`Independence of the reviewer: ${independence}${reason ? `, because ${reason}` : ''}`);
  }
  lines.push(`Covers: ${cleanText([...Object.keys(covers), ...Object.keys(sources)].join(', '), 2000)}`);
  const isRerun = judged && judged.computed !== 'pass';
  const next = isRerun ? describeRerun(root, { slug, check, report: file, source }) : [`Next: ${uxCommand(`status ${slug}`)}`];
  return [...lines, `Record: ${saveRecord(root, slug, 'evidence', record)}`, ...next];
}

module.exports = { recordEvidence };
