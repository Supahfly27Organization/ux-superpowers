'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PROJECT, featureDir } = require('../artifacts.cjs');
const { readRevision } = require('../design-store.cjs');
const { latest } = require('../gates.cjs');
const { toRel } = require('../paths.cjs');
const { validate } = require('../schema.cjs');
const { readFolder } = require('../support.cjs');
const { CRITERIA, isCheckedByAxe } = require('../wcag.cjs');
const accessibilitySchema = require('../../../schemas/accessibility-report.schema.json');
const usabilitySchema = require('../../../schemas/usability.schema.json');

const MAX_LISTED = 5;
const NUMBERED = /^([1-9]\d{0,5})\.json$/;
const RESULT = /^(real|simulated)-[a-z0-9-]+\.json$/;
/** What automation can say. A pass, or that a criterion does not apply, takes somebody who looks. */
const AUTOMATED = ['fail', 'manual-needed'];
const EMAIL = /[^\s@"<>]+@[^\s@"<>]+\.[a-z]{2,}/i;
/** Fields that only a session with people can fill. */
const FROM_PEOPLE = ['person', 'outcome', 'seconds'];

/** The first few of a list, and how many more there are. */
const some = (items, separator = ', ') =>
  `${items.slice(0, MAX_LISTED).join(separator)}${items.length > MAX_LISTED ? ` and ${items.length - MAX_LISTED} more` : ''}`;

function jsonFiles(root, slug, folder) {
  const dir = path.join(featureDir(root, slug), folder);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => name.endsWith('.json')).map((name) => ({ name, file: toRel(root, path.join(dir, name)) }));
}

/** The content of a report as {data}, with a {message} when it cannot be used. */
function readReport({ file }, schema, { slug, readText }) {
  let data;
  try {
    data = JSON.parse(readText(file) ?? '');
  } catch (error) {
    return { message: `is not valid JSON: ${error.message.replace(/\s+/g, ' ')}` };
  }
  const errors = validate(schema, data);
  if (errors.length) return { data, message: `cannot be used: ${some(errors, '; ')}` };
  if (data.feature !== slug) return { data, message: `is about the feature "${data.feature}": write "${slug}", or move it there` };
  return { data };
}

// ---- Accessibility

const REVISION = /\/design-requests\/([1-9]\d{0,5})\/revisions\/([1-9]\d{0,5})\/files\//;

/** True when the prototypes of the feature are a design from outside of which only pictures came back. */
function isOnlyPictures({ root, slug, nodes }) {
  const files = [...nodes.values()].filter(({ kind, scope }) => kind === 'PROTO' && scope === 'feature').flatMap(({ data }) => data.files ?? []);
  const places = files.map((file) => REVISION.exec(file));
  if (!places.length || !places.every(Boolean)) return false;
  try {
    const revisions = new Map(places.map(([, request, number]) => [`${request}/${number}`, [Number(request), Number(number)]]));
    const artboards = [...revisions.values()].flatMap(([request, number]) => {
      const { matched, unknown } = readRevision(root, slug, request, number).data.artboards;
      return [...matched, ...unknown].filter(({ fidelity }) => fidelity);
    });
    return artboards.length > 0 && artboards.every(({ fidelity }) => fidelity === 'image');
  } catch {
    return false; // The rule "files" reports a revision that cannot be used.
  }
}

/** What is wrong with the results of an accessibility report, as messages. */
function judgeCriteria({ target, tool, looked, criteria }, context) {
  const messages = [];
  const ids = criteria.map(({ id }) => id);
  const known = CRITERIA.map(({ id }) => id);
  const missing = known.filter((id) => !ids.includes(id));
  const twice = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  const unknown = ids.filter((id) => !known.includes(id));
  if (missing.length) {
    messages.push(`leaves out ${missing.length} of the ${known.length} criteria: ${some(missing)}. Add each one. `
      + 'What nobody looked at is "not-tested", with the reason in "note"');
  }
  if (twice.length) messages.push(`has ${some(twice)} more than once: keep one result for each`);
  if (unknown.length) messages.push(`has ${some(unknown)}, which is no criterion of WCAG 2.2 at level A or AA: remove it`);

  const automated = criteria.filter(({ id, method }) => method === 'automated' && known.includes(id));
  // The list says what axe-core can find. Another tool may have other rules.
  const isAxe = !tool || /\baxe\b/i.test(tool.name);
  for (const { id, status } of automated) {
    if (isAxe && !isCheckedByAxe(id)) {
      messages.push(`says that ${id} is "${status}" by automation, but axe-core has no rule for it. Check it yourself and write "manual"`);
    } else if (!AUTOMATED.includes(status)) {
      messages.push(`says that ${id} is "${status}" by automation, but a tool checks only a part of it. Check the rest yourself and `
        + 'write "manual", or write "manual-needed"');
    }
  }
  if (automated.length && !tool) messages.push('has results of a tool: name it and its version in "tool"');

  const passed = criteria.filter(({ status }) => status === 'pass');
  const hasPage = looked.some(({ as }) => as !== 'image') && !(target === 'design' && isOnlyPictures(context));
  if (passed.length && !hasPage) {
    messages.push(`says "pass" for ${passed.length} criteria, but there were only pictures to look at. A picture can show a fault. It proves `
      + 'no names, keyboard or real colors: write "manual-needed", and check them in the app');
  }
  return messages;
}

/** A note when the last result of the design is a pass, although its report says that a criterion is not met. */
function comparePass({ root, slug, readText }) {
  const records = readFolder(root, slug, 'evidence').map(({ data }) => data).filter(({ check }) => check === 'accessibility-design');
  const { verdict, report } = records.length ? latest(records) : {};
  if (verdict !== 'pass' || !report) return [];
  const { data, message } = readReport({ file: report.path }, accessibilitySchema, { slug, readText });
  const failed = message ? [] : data.criteria.filter(({ status }) => status === 'fail').map(({ id }) => id);
  return failed.length ? [{
    file: report.path, severity: 'note',
    message: `says "fail" for ${some(failed)}, but accessibility-design was recorded as "pass" with it. Correct the design and check it again, `
      + 'or let the reviewer correct the report',
  }] : [];
}

/** Only the newest report of the design and the newest of the app count. The older ones stay as they were. */
function checkAccessibility(context) {
  const reports = jsonFiles(context.root, context.slug, 'accessibility')
    .map((one) => ({ ...one, number: Number(NUMBERED.exec(one.name)?.[1] ?? NaN) }));
  const misnamed = reports.filter(({ number }) => Number.isNaN(number))
    .map(({ file }) => ({ file, message: 'has no number as its name, so nobody can tell which report is the newest: name it <n>.json with the next number' }));
  const newest = new Set();
  const found = reports.filter(({ number }) => number).sort((a, b) => b.number - a.number).flatMap((report) => {
    const { data, message } = readReport(report, accessibilitySchema, context);
    // One that does not say what it is about matters only as the newest of all.
    const isTarget = ['design', 'app'].includes(data?.target);
    if (isTarget ? newest.has(data.target) : newest.size) return [];
    newest.add(isTarget ? data.target : 'unknown');
    return (message ? [message] : judgeCriteria(data, context)).map((text) => ({ file: report.file, message: text }));
  });
  return [...misnamed, ...found, ...comparePass(context)];
}

// ---- Usability

function judgeUsability(name, data) {
  const { kind, source, tasks, results } = data;
  const isReal = kind === 'real';
  if (!name.startsWith(`${kind}-`)) {
    return [`has the kind "${kind}", but its name says something else: nobody may take a simulated result for a real one. `
      + `Name it ${kind}-<n>.json`];
  }
  const messages = [];
  const unknown = [...new Set(results.map(({ task }) => task))].filter((task) => !tasks.some(({ id }) => id === task));
  if (unknown.length) messages.push(`has results for ${some(unknown.map((task) => `"${task}"`))}, which is not among its tasks`);
  if (EMAIL.test(JSON.stringify(data))) messages.push('holds an email address: remove it. Results name nobody, only "person 3"');
  if (isReal) {
    const lacks = ['person', 'outcome'].filter((field) => results.some((result) => result[field] === undefined));
    if (!source) lacks.push('source');
    if (lacks.length) messages.push(`is a test with people, but lacks ${lacks.map((field) => `"${field}"`).join(' and ')}. Without people it is "simulated"`);
  } else {
    const claimed = FROM_PEOPLE.filter((field) => results.some((result) => result[field] !== undefined));
    if (source !== undefined) claimed.push('source');
    if (claimed.length) messages.push(`is simulated, so nobody took part: remove ${claimed.map((field) => `"${field}"`).join(' and ')}`);
  }
  return messages;
}

function checkUsability(context) {
  return jsonFiles(context.root, context.slug, 'usability').flatMap(({ name, file }) => {
    if (!RESULT.test(name)) return [{ file, message: 'does not say how it came about: name it real-<n>.json after a test with people, or simulated-<n>.json' }];
    const { data, message } = readReport({ file }, usabilitySchema, context);
    return (message ? [message] : judgeUsability(name, data)).map((text) => ({ file, message: text }));
  });
}

/** Reports of reviews say what was really checked, by whom and how. */
function check(context) {
  if (context.slug === PROJECT) return [];
  return [...checkAccessibility(context), ...checkUsability(context)].map((problem) => ({ id: null, severity: 'error', ...problem }));
}

module.exports = { rule: 'reports', check };
