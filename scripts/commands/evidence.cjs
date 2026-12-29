'use strict';

const path = require('node:path');
const { hashProjectFile, loadFeature } = require('../lib/artifacts.cjs');
const { agentKey, authorship } = require('../lib/events.cjs');
const { EVIDENCE_COVERS, VERIFIED_CHECKS, nodesForCheck } = require('../lib/gates.cjs');
const { canonicalJson } = require('../lib/hash.cjs');
const { REVIEW_ROUNDS, findFiles, toRel, uxCommand } = require('../lib/paths.cjs');
const { assertOneOf, bullets, isBlank, misuse, now, readFeature, readFolder, refusal, saveRecord } = require('../lib/support.cjs');
const { cleanText } = require('../lib/text.cjs');
const { describeUnitRerun, judgeUnitReportFile } = require('../lib/unit-report.cjs');
const { describeRerun, judgeReportFile } = require('../lib/web-report.cjs');
const evidenceSchema = require('../../schemas/evidence.schema.json');

/** The one check that the author of the work may run. It is a test run, not a review. */
const SELF_CHECK = 'engineering-tests';
/** After this many failed reviews in a row, a person decides how to go on. */
const MAX_FAILED = 3;
/** The tools whose report gives the verdict, and the check that each of them is for. */
const TOOL_CHECKS = { playwright: 'ux-verification', vitest: SELF_CHECK, jest: SELF_CHECK };

/** Project-relative with forward slashes, whichever way a path or glob was typed. */
function toGlob(root, typed) {
  if (path.isAbsolute(typed)) return toRel(root, typed);
  return typed.split(path.sep).join('/');
}

/** The hash of every source: the files named by --source and, for checks about code, the component files. */
function collectSources(root, check, nodes, globs) {
  const files = new Set();
  for (const typed of globs) {
    const matches = [...findFiles(root, toGlob(root, typed))];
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

function readAuthors(root, covers, files) {
  try {
    return authorship(root, covers, files);
  } catch (error) {
    throw error.isLogProblem ? misuse(`No evidence was recorded. ${error.message}`) : error;
  }
}

/**
 * Whether the reviewer is someone other than the authors. Throws when the reviewer is one of them.
 * An ID that the log does not know may be a mistyped or invented one, so it proves nothing.
 */
function checkIndependence(root, id, covers, sources) {
  const { authors, unknown, agents } = readAuthors(root, covers, Object.keys(sources));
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

/** The acceptance criteria that ux-verification has to prove by tests. */
const criteriaOf = (nodes) => nodes.filter(({ kind, scope }) => kind === 'AC' && scope === 'feature');

/** With criteria, a pass has to come from the report of the tests. A reviewer may always find something worse. */
function assertProven(root, { tool, slug, check, given, nodes, source, report }) {
  if (check !== TOOL_CHECKS.playwright || tool !== undefined || given !== 'pass' || !criteriaOf(nodes).length) return;
  const file = toGlob(root, report ?? 'playwright-report.json');
  throw refusal(['No evidence was recorded: the feature has acceptance criteria, so a pass needs the Playwright report of their tests',
    ...describeRerun(root, { slug, check, report: file, source })].join('\n'));
}

function assertTool(tool, check) {
  assertOneOf('--tool', tool, Object.keys(TOOL_CHECKS));
  if (check !== TOOL_CHECKS[tool]) throw misuse(`--tool ${tool} gives the verdict of ${TOOL_CHECKS[tool]}, not of ${check}`);
}

/**
 * The exit code of a test run as a number, or undefined without the option. An empty variable of the shell, or the
 * True of PowerShell, must not count as 0.
 */
function readExitCode(typed, tool) {
  if (typed === undefined) return undefined;
  if (TOOL_CHECKS[tool] !== SELF_CHECK) throw misuse('--exit-code belongs to --tool vitest and --tool jest');
  if (!/^-?\d{1,10}$/.test(typed)) {
    throw misuse(`--exit-code is "${typed}" and not a whole number. Take it directly after the run, in the same call: $? in Bash, `
      + '$LASTEXITCODE in PowerShell');
  }
  return Number(typed);
}

/** Judges the report of a tool: the verdict, what the record keeps, and the lines for the user. */
function judgeWithTool(root, { tool, slug, check, given, nodes, sources, source, report, exitCode }) {
  const isUnit = TOOL_CHECKS[tool] === SELF_CHECK;
  const covered = { criteria: criteriaOf(nodes), sources: Object.keys(sources), given };
  const { verdict, computed, problems, notes = [], sha256, details } =
    isUnit ? judgeUnitReportFile(root, report, { tool, exitCode, ...covered }) : judgeReportFile(root, report, covered);
  const lines = [...bullets(problems), ...notes];
  if (verdict !== computed) lines.unshift(`The report alone gives ${computed}. The worse verdict of --verdict counts`);
  // The two are equally bad, and what the report says is more exact.
  else if (given === 'not-verified' && verdict !== given) lines.unshift(`${verdict} is recorded and not your ${given}, because the report does not count`);
  return {
    verdict, details, lines, fields: { tool, report: { path: report, sha256 } },
    next: computed === 'pass' ? null
      : isUnit ? describeUnitRerun(root, { tool, slug, check, report, source }) : describeRerun(root, { slug, check, report, source }),
  };
}

/** The path and hash of a report that nobody judges here. */
function describeReport(root, typed) {
  const file = toGlob(root, typed);
  const sha256 = hashProjectFile(root, file);
  if (!sha256) throw refusal(`No evidence was recorded: the report ${typed} cannot be read in this project`);
  return { path: file, sha256 };
}

/**
 * How often this check of the feature has failed without a pass between, up to this record. The time in the records decides,
 * because their order in the folder can differ after a merge. Records that cannot be read are left out: `ux status` names them.
 * A result that was recorded again only to correct the ID of the agent counts once.
 */
function countFailed(root, { check, feature, verdict, at }) {
  if (verdict !== 'fail') return 0;
  const time = (record) => Date.parse(record.at);
  const { agents } = authorship(root, {});
  const isKnown = ({ producer }) => agents.has(agentKey(producer.id));
  const contentOf = (record) => canonicalJson([record.verdict, record.covers, record.sources]);
  const isCorrected = (record, next) => next && !isKnown(record) && isKnown(next) && contentOf(record) === contentOf(next);
  const verdicts = readFolder(root, feature, 'evidence').map(({ data }) => data)
    .filter((record) => record.check === check && ['pass', 'fail'].includes(record.verdict) && time(record) <= Date.parse(at))
    .sort((a, b) => time(a) - time(b))
    .filter((record, i, sorted) => !isCorrected(record, sorted[i + 1])).map((record) => record.verdict);
  return verdicts.length - 1 - verdicts.lastIndexOf('pass');
}

/** The line that asks for a person after too many failed reviews. The result is already recorded, so nothing here may fail. */
function describeRounds(root, record) {
  if (record.check === SELF_CHECK) return [];
  let count = 0;
  try {
    count = countFailed(root, record);
  } catch (error) {
    return [`The failed reviews could not be counted: ${cleanText(error.message)}. The rule for when to stop: ${REVIEW_ROUNDS}`];
  }
  if (count < MAX_FAILED) return [];
  return [`This is failed review ${count} of ${record.check} in a row. Ask the person before another round. The rule: ${REVIEW_ROUNDS}`];
}

function recordEvidence({ root, args: [slug, check], options: { verdict: given, source = [], report, tool, by, 'exit-code': typedExitCode } }) {
  assertOneOf('The check', check, Object.keys(EVIDENCE_COVERS));
  if (tool !== undefined) {
    assertTool(tool, check);
    if (given === undefined && check !== SELF_CHECK) {
      throw misuse('--verdict is missing. Add the verdict of the reviewer: the report shows only what the tests check, and the worse '
        + 'of both counts');
    }
  }
  const exitCode = readExitCode(typedExitCode, tool);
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
  assertProven(root, { tool, slug, check, given, nodes, source, report });
  const covers = Object.fromEntries(nodesForCheck(check, nodes).map((node) => [node.id, node.own]));
  const sources = collectSources(root, check, nodes, source);
  if (!Object.keys(covers).length && !Object.keys(sources).length) {
    throw refusal(`No evidence was recorded: ${slug} has nothing that ${check} covers. `
      + 'Name the checked files with --source <glob>');
  }
  const judged = tool && judgeWithTool(root, { tool, slug, check, given, nodes, sources, source, exitCode, report: toGlob(root, report) });
  const verdict = judged?.verdict ?? given;
  const record = {
    schema: 'ux/evidence@1', check, feature: slug, verdict, covers, sources, producer: { type: 'agent', id, role }, at: now(),
    ...judged?.fields,
  };
  if (judged) record.details = judged.details;
  if (!judged && report !== undefined) record.report = describeReport(root, report);
  const lines = [`Recorded ${check} for ${slug}: ${verdict}`, ...(judged?.lines ?? [])];
  if (check !== SELF_CHECK) {
    const { independence, reason } = checkIndependence(root, id, covers, sources);
    record.details = { ...record.details, independence, ...(reason && { reason }) };
    lines.push(`Independence of the reviewer: ${independence}${reason ? `, because ${reason}` : ''}`);
  }
  lines.push(`Covers: ${cleanText([...Object.keys(covers), ...Object.keys(sources)].join(', '), 2000)}`);
  const next = judged?.next ?? [`Next: ${uxCommand(`status ${slug}`)}`];
  return [...lines, `Record: ${saveRecord(root, slug, 'evidence', record)}`, ...next, ...describeRounds(root, record)];
}

module.exports = { recordEvidence };
