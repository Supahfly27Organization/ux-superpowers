#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { PROJECT, featureDir, hashProjectFile, loadFeature, loadProject } = require('./lib/artifacts.cjs');
const { loadConfig } = require('./lib/config.cjs');
const { coversFor, deriveFeature, deriveProject } = require('./lib/derive.cjs');
const { FILE_PREFIX, allNodes, authorship, ensureLocal, featureNames } = require('./lib/events.cjs');
const { CHECKPOINTS, EVIDENCE_COVERS, nodesForCheck, openCriticalFindings } = require('./lib/gates.cjs');
const { findRoot, layout, matchGlob, toRel, uxCommand } = require('./lib/paths.cjs');
const { readRecords, writeRecord } = require('./lib/records.cjs');
const {
  NAMES, assertRequestable, assertWaivable, createRequest, isBlank, misuse, openRejections, pendingRequests, randomChars,
  readFeature, recordDir, refusal,
} = require('./lib/requests.cjs');
const { validate } = require('./lib/schema.cjs');
const evidenceSchema = require('../schemas/evidence.schema.json');
const featureSchema = require('../schemas/feature.schema.json');
const findingSchema = require('../schemas/finding.schema.json');
const nodesSchema = require('../schemas/nodes.schema.json');

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NODE_KINDS = nodesSchema.properties.nodes.items.properties.kind.enum;
const SETTLED = ['passed', 'waived', 'not-applicable'];
/** The checks about code. Their evidence always includes the files of the feature's components. */
const CODE_CHECKS = ['engineering-tests', 'frontend-review', 'ux-verification'];
/** The one check that the author of the work may run. */
const SELF_CHECK = 'engineering-tests';
/** Folders that a wildcard in --source does not enter. */
const SKIPPED_FOLDERS = new Set(['.git', '.ux-superpowers', 'node_modules']);

const bullets = (lines, indent = '  ') => lines.map((line) => `${indent}- ${line}`);
const now = () => new Date().toISOString();

function assertOneOf(name, value, allowed) {
  if (!allowed.includes(value)) throw misuse(`${name} "${value}" is not known. Use one of ${allowed.join(', ')}`);
}

/** Creates a JSON file, or returns false when there is one already. */
function createJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx' });
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  }
}

function newId(kind, slug, taken) {
  for (;;) {
    const id = `${kind}-${slug}-${randomChars(4)}`;
    if (!taken.has(id)) return id;
  }
}

/** Writes a record and returns its path relative to the root. */
function saveRecord(root, owner, folder, record) {
  const dir = recordDir(root, owner, folder);
  return toRel(root, path.join(dir, writeRecord(dir, record)));
}

// ---- init, feature, id

function init({ cwd }) {
  const existing = findRoot(cwd);
  if (existing) {
    throw refusal(`${layout(existing).config} already exists. Edit it, or see the project with: ${uxCommand('status')}`);
  }
  const { config } = layout(cwd);
  const created = createJson(config, { schema: 'ux/config@1', enforcement: 'warn', ui: { include: [] } });
  if (!created) throw refusal(`${config} already exists and was not changed`);
  ensureLocal(cwd);
  return [
    `Created ${toRel(cwd, config)} and .ux-superpowers/.gitignore in ${cwd}`,
    'Next: list the UI files under ui.include in config.json, for example "src/**/*.tsx". Until then no file counts as UI.',
    `Then create a feature: ${uxCommand('feature <slug> --title <title> --type <type>')}`,
  ];
}

function createFeature({ root, args: [slug], options: { title, type } }) {
  const data = { schema: 'ux/feature@1', slug, title, changeType: type, sources: [], documents: [] };
  const errors = validate(featureSchema, data);
  if (errors.length) throw misuse(`The feature was not created. ${errors.join('; ')}`);
  const file = path.join(featureDir(root, slug), 'feature.json');
  if (!createJson(file, data)) throw refusal(`${toRel(root, file)} already exists and was not changed`);
  return [
    `Created ${toRel(root, file)}`,
    'Next: list the code of this feature under sources, for example "src/checkout/**", and its documents under documents.',
    `Then see what is missing: ${uxCommand(`status ${slug}`)}`,
  ];
}

function printId({ root, args: [kind, slug] }) {
  assertOneOf('The kind', kind, NODE_KINDS);
  if (!SLUG.test(slug)) throw misuse(`"${slug}" cannot be part of an ID. Use lowercase letters, digits and single hyphens`);
  return [newId(kind, slug, new Set(allNodes(root).map(({ id }) => id)))];
}

// ---- status

/** What a checkpoint lacks besides a signature: derive.cjs says "request approval" where a decision settles it. */
const beyondSignature = (missing) => missing.filter((text) => !text.includes('request approval'));

/** True when an agent may approve this checkpoint. The foundation is not in the policy: it always needs a person. */
function isOpenToAgents(root, checkpoint) {
  const { config, errors } = loadConfig(root);
  return !errors.length && config.approvals[checkpoint] === 'agent';
}

/** One sentence with the next thing to do for a feature or the project. `project` is the status of the project. */
function nextStep(root, status, project, pending) {
  const owner = status.feature;
  const open = Object.keys(status.checkpoints).find((name) => !SETTLED.includes(status.checkpoints[name].status));
  const evidence = (check) => uxCommand(`evidence ${owner} ${check} --verdict <verdict> --by <role>:<agent-id>`);
  if (!open) return status.owed.length ? `run ${status.owed[0]}, then ${evidence(status.owed[0])}` : 'nothing is open';

  const requests = pending.filter(({ feature, checkpoint }) => feature === owner && checkpoint === open);
  if (requests.length) {
    const typed = requests.map(({ code, kind }) => `/ux-superpowers:approve ${code} (${NAMES[kind]})`);
    return `a person decides by typing ${typed.join(' or ')}`;
  }

  const { status: state, missing } = status.checkpoints[open];
  const rest = beyondSignature(missing);
  if (state !== 'rejected' && !rest.length) {
    return uxCommand(isOpenToAgents(root, open) ? `approve ${owner} ${open} --by <role>` : `request ${owner} ${open}`);
  }
  if (owner !== PROJECT && !SETTLED.includes(project.checkpoints.foundation.status)) {
    const shared = Object.keys(project.nodes).filter((id) => project.nodes[id] !== 'approved');
    const isShared = (text) => ['project foundation', ...shared].some((name) => text.includes(name));
    if (rest.some(isShared)) return nextStep(root, project, project, pending);
  }
  const check = Object.keys(EVIDENCE_COVERS).find((name) => rest[0]?.includes(`${name} evidence`));
  if (check) return `run ${check}, then ${evidence(check)}`;
  return `settle the points above, then ${uxCommand(`status ${owner}`)}`;
}

function describeStatus(root, status, project, pending) {
  const isProject = status.feature === PROJECT;
  const title = isProject ? '' : loadFeature(root, status.feature).feature?.title ?? '';
  const lines = [isProject ? 'Project' : `${status.feature} (${status.changeType})${title && `: ${title}`}`];
  for (const [name, { status: state, missing }] of Object.entries(status.checkpoints)) {
    lines.push(`  ${name.padEnd(10)} ${state}`);
    // A blocked checkpoint waits for the one above it, so its own list can wait too.
    if (state !== 'blocked') lines.push(...bullets(missing, '    '));
  }
  const shown = lines.join('\n');
  const repair = status.invalid.map(({ file, message }) => `${file}: ${message}`).filter((text) => !shown.includes(text));
  if (repair.length) lines.push('Files to repair:', ...bullets(repair));
  if (status.problems.length) lines.push('Problems:', ...bullets(status.problems));
  if (status.owed.length) lines.push(`Owed while the exception holds: ${status.owed.join(', ')}`);
  return [...lines, `Next: ${nextStep(root, status, project, pending)}`];
}

function summarize(root, status, project, pending) {
  const states = Object.entries(status.checkpoints).map(([name, { status: state }]) => `${name} ${state}`);
  const name = status.feature === PROJECT ? 'Project' : `${status.feature} (${status.changeType})`;
  return [`${name}: ${states.join(', ')}`, `  Next: ${nextStep(root, status, project, pending)}`];
}

function describeUiSetting(root) {
  const { config, errors } = loadConfig(root);
  if (errors.length || config.ui.include.length) return [];
  return ['ui.include in docs/ux-superpowers/config.json is empty, so no file counts as UI and no edit is checked.', ''];
}

function showStatus({ root, args: [owner], options: { json } }) {
  const names = featureNames(root);
  if (owner !== undefined && owner !== PROJECT && !names.includes(owner)) {
    throw misuse(`There is no feature "${owner}". Use one of: ${[PROJECT, ...names].join(', ')}`);
  }
  const project = deriveProject(root);
  if (owner !== undefined) {
    const status = owner === PROJECT ? project : deriveFeature(root, owner);
    if (json) return [JSON.stringify(status, null, 2)];
    return [...describeUiSetting(root), ...describeStatus(root, status, project, pendingRequests(root))];
  }
  const features = names.map((name) => deriveFeature(root, name));
  if (json) return [JSON.stringify({ project, features }, null, 2)];
  const pending = pendingRequests(root);
  const lines = [project, ...features].flatMap((status) => summarize(root, status, project, pending));
  if (!features.length) {
    lines.push(`There are no features yet. Create one: ${uxCommand('feature <slug> --title <title> --type <type>')}`);
  }
  return [...describeUiSetting(root), ...lines, `Details: ${uxCommand('status <feature>')}`];
}

// ---- request, waive, exception

const HEADINGS = {
  approve: () => 'APPROVAL REQUEST',
  waive: ({ until }) =>
    `WAIVER REQUEST. This is not an approval: until ${until}, work goes on without passing this checkpoint`,
  exception: ({ until }) =>
    `EXCEPTION REQUEST. This is not an approval: until ${until}, the emergency may go out and its checks are owed`,
};

function describeCovered(nodes, id) {
  if (id.startsWith(FILE_PREFIX)) return id.slice(FILE_PREFIX.length);
  const { file, data } = nodes.get(id);
  return data.title ? `${id} "${data.title}" in ${file}` : `${id} in ${file}`;
}

/** Everything the person who signs needs to see, then the code. */
function ask(root, { feature, checkpoint, kind, ...terms }) {
  const { code, covers, expires } = createRequest(root, { feature, checkpoint, kind, ...terms });
  const isProject = feature === PROJECT;
  const { nodes } = isProject ? loadProject(root) : loadFeature(root, feature);
  const status = isProject ? deriveProject(root) : deriveFeature(root, feature);
  const { records } = readRecords(recordDir(root, feature, 'findings'), findingSchema);
  const section = (title, lines) => (lines.length ? ['', title, ...bullets(lines)] : []);
  const covered = Object.keys(covers).map((id) => describeCovered(nodes, id));
  const critical = openCriticalFindings(records.map(({ data }) => data));
  const missing = beyondSignature(status.checkpoints[checkpoint].missing)
    .filter((text) => !critical.some(({ id }) => text.includes(id)));

  return [
    HEADINGS[kind](terms),
    `Checkpoint: ${checkpoint} of ${feature}`,
    ...(terms.reason ? [`Reason: ${terms.reason}`] : []),
    ...section('Covers:', covered.length ? covered : ['nothing yet: it ends as soon as something is added']),
    ...section('Confirming overrides the earlier rejection of this same content:',
      openRejections(root, feature, checkpoint, covers).map(({ data }) => `${data.reason} (${data.approver.id}, ${data.at})`)),
    ...section('Open critical findings:', critical.map((finding) =>
      `${finding.id} (${finding.nodes.join(', ') || feature}): ${finding.evidence}. Recommended: ${finding.recommendation}`)),
    ...section(kind === 'approve'
      ? 'Still missing, which this decision does not settle:'
      : 'Not done, and let through by this decision:', missing),
    '',
    'Show all of this to the person who decides. Only that person can confirm, by typing:',
    `  /ux-superpowers:approve ${code}`,
    'or refuse, by typing:',
    `  /ux-superpowers:reject ${code} <reason>`,
    `The code works once, for exactly this content, until ${expires}.`,
  ];
}

const request = ({ root, args: [feature, checkpoint] }) => ask(root, { feature, checkpoint, kind: 'approve' });

function waive({ root, args: [feature, checkpoint], options: { reason, until } }) {
  const terms = { feature, checkpoint, kind: 'waive' };
  assertRequestable(root, terms);
  assertWaivable(root, terms);
  return ask(root, { ...terms, reason, until });
}

const requestException = ({ root, args: [feature], options: { reason, until } }) =>
  ask(root, { feature, checkpoint: 'verified', kind: 'exception', reason, until });

// ---- approve

/** Records the caller as an agent, whatever it says about itself. */
function approve({ root, args: [feature, checkpoint], options: { by } }) {
  assertRequestable(root, { feature, checkpoint, kind: 'approve' });
  const { errors } = loadConfig(root);
  if (errors.length) throw misuse(`Agents cannot approve while the policy cannot be read. Repair ${errors.join('; ')}`);
  const askPerson = `Run ${uxCommand(`request ${feature} ${checkpoint}`)} and show the result to a person, `
    + 'who confirms by typing /ux-superpowers:approve <code>';
  if (!isOpenToAgents(root, checkpoint)) throw refusal(`The policy requires a person for ${checkpoint}. ${askPerson}`);
  const covers = coversFor(root, feature, checkpoint);
  if (!Object.keys(covers).length) {
    throw refusal(`There is nothing to approve for ${checkpoint} yet. See what is missing: ${uxCommand(`status ${feature}`)}`);
  }
  const rejections = openRejections(root, feature, checkpoint, covers).map(({ data }) => data.reason);
  if (rejections.length) {
    throw refusal(`This content was rejected (${rejections.join('; ')}). Change it, or let a person override that. ${askPerson}`);
  }

  const file = saveRecord(root, feature, 'decisions', {
    schema: 'ux/decision@1',
    decision: 'approve',
    feature,
    checkpoint,
    covers,
    approver: { type: 'agent', id: `agent:${by}`, assurance: 'none' },
    at: now(),
  });
  const { status, missing } = deriveFeature(root, feature).checkpoints[checkpoint];
  const outcome = `Approved ${checkpoint} of ${feature} as agent:${by}. The checkpoint is now ${status}.`;
  return [outcome, ...bullets(missing), `Record: ${file}`];
}

// ---- evidence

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
  for (const { id, file: listedIn, data } of CODE_CHECKS.includes(check) ? nodes.filter(isComponent) : []) {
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

/** Whether the reviewer is someone other than the authors. Throws when the reviewer is one of them. */
function checkIndependence(root, id, covers, sources) {
  const { authors, complete } = authorship(root, covers, Object.keys(sources));
  if (id && authors.includes(id)) {
    throw refusal(`No evidence was recorded: ${id} wrote part of what this review covers. Let another agent review it, `
      + 'and pass the ID of that agent: --by <role>:<agent-id>');
  }
  if (id && complete) return { independence: 'verified' };
  const why = id ? 'some of the content was edited without a logged author' : '--by has no agent ID';
  return { independence: 'unverified', why };
}

function recordEvidence({ root, args: [slug, check], options: { verdict, source = [], report, by } }) {
  assertOneOf('The check', check, Object.keys(EVIDENCE_COVERS));
  assertOneOf('--verdict', verdict, evidenceSchema.properties.verdict.enum);
  const [, role, id = ''] = /^([^:]*)(?::(.*))?$/s.exec(by.trim());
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
  const record = {
    schema: 'ux/evidence@1', check, feature: slug, verdict, covers, sources, producer: { type: 'agent', id, role }, at: now(),
  };
  if (report !== undefined) {
    const file = toGlob(root, report);
    const sha256 = hashProjectFile(root, file);
    if (!sha256) throw refusal(`No evidence was recorded: the report ${report} cannot be read in this project`);
    record.report = { path: file, sha256 };
  }
  const lines = [`Recorded ${check} for ${slug}: ${verdict}`];
  if (check !== SELF_CHECK) {
    const { independence, why } = checkIndependence(root, id, covers, sources);
    record.details = { independence };
    lines.push(`Independence of the reviewer: ${independence}${why ? `, because ${why}` : ''}`);
  }
  lines.push(`Covers: ${[...Object.keys(covers), ...Object.keys(sources)].join(', ')}`);
  return [...lines, `Record: ${saveRecord(root, slug, 'evidence', record)}`, `Next: ${uxCommand(`status ${slug}`)}`];
}

// ---- finding

function addFinding(root, slug, taken, { severity, nodes: ids = [], evidence, recommendation }) {
  assertOneOf('--severity', severity, findingSchema.properties.severity.enum);
  const nodes = ids.flatMap((text) => text.split(',')).map((id) => id.trim()).filter(Boolean);
  const known = loadFeature(root, slug).nodes;
  const unknown = nodes.filter((id) => !known.has(id));
  if (unknown.length) {
    throw misuse(`--nodes names ${unknown.join(', ')}, which ${slug} does not have. Its nodes: ${[...known.keys()].join(', ')}`);
  }
  return { id: newId('FND', slug, taken), severity, status: 'open', nodes, evidence, recommendation };
}

/** The latest record of the finding with another status. */
function changeFinding(slug, findings, { id, status }) {
  assertOneOf('--status', status, ['fixed', 'wont-fix']);
  const history = findings.filter((finding) => finding.id === id);
  if (!history.length) {
    const ids = [...new Set(findings.map((finding) => finding.id))].join(', ') || 'none';
    throw misuse(`${slug} has no finding ${id}. Its findings: ${ids}`);
  }
  const latest = history.reduce((a, b) => (Date.parse(b.at) < Date.parse(a.at) ? a : b));
  if (status === 'wont-fix' && (latest.severity === 'critical' || openCriticalFindings(history).length)) {
    throw refusal(`${id} is critical, so it cannot be set aside like this. Fix it, or ask a person to waive the checkpoint `
      + `that it holds up: ${uxCommand(`waive ${slug} <checkpoint> --reason <reason> --until <date>`)}`);
  }
  return { ...latest, status };
}

function recordFinding({ root, args: [slug], options }) {
  const CONTENT = ['severity', 'nodes', 'evidence', 'recommendation'];
  readFeature(root, slug);
  const isChange = options.id !== undefined;
  const [wanted, excluded] = isChange ? [['status'], CONTENT] : [CONTENT, ['status']];
  requireOptions(options, wanted);
  const wrong = excluded.find((name) => options[name] !== undefined);
  if (wrong) {
    throw misuse(`--${wrong} ${isChange ? 'cannot be changed: record a new finding' : 'needs --id: a new finding is open'}`);
  }

  const findings = readRecords(recordDir(root, slug, 'findings'), findingSchema).records.map(({ data }) => data);
  const finding = isChange
    ? changeFinding(slug, findings, options)
    : addFinding(root, slug, new Set(findings.map(({ id }) => id)), options);
  const file = saveRecord(root, slug, 'findings', { ...finding, schema: 'ux/finding@1', feature: slug, at: now() });
  return [`Recorded ${finding.id} for ${slug}: ${finding.severity}, ${finding.status}`, `Record: ${file}`];
}

// ---- Command line

/**
 * To add a command, add an entry. `args` is [fewest, most] positional arguments and `options` maps
 * names to "text", "list" (takes every following value) or "flag". `run({root, cwd, args, options})`
 * returns lines to print, or {lines, exitCode}, or throws refusal() for exit 1 and misuse() for exit 2.
 */
const COMMANDS = {
  init: { usage: 'init', about: 'Creates config.json here', args: [0, 0], run: init, withoutProject: true },
  feature: {
    usage: 'feature <slug> --title <title> --type <type>', about: 'Creates feature.json', args: [1, 1],
    options: { title: 'text', type: 'text' }, required: ['title', 'type'], run: createFeature,
  },
  id: { usage: 'id <KIND> <slug>', about: 'Prints a new unique ID', args: [2, 2], run: printId },
  status: {
    usage: 'status [feature] [--json]', about: 'Shows the checkpoints, what is missing and the next command', args: [0, 1],
    options: { json: 'flag' }, run: showStatus,
  },
  request: {
    usage: 'request <feature> <checkpoint>', about: 'Asks a person to approve. For shared files: request project foundation',
    args: [2, 2], run: request,
  },
  waive: {
    usage: 'waive <feature> <checkpoint> --reason <reason> --until <date>', about: 'Asks a person for a waiver', args: [2, 2],
    options: { reason: 'text', until: 'text' }, required: ['reason', 'until'], run: waive,
  },
  exception: {
    usage: 'exception <feature> --reason <reason> --until <date>', about: 'Asks a person to let an emergency through',
    args: [1, 1], options: { reason: 'text', until: 'text' }, required: ['reason', 'until'], run: requestException,
  },
  approve: {
    usage: 'approve <feature> <checkpoint> --by <role>', about: 'Records the approval of an agent, where the policy allows it',
    args: [2, 2], options: { by: 'text' }, required: ['by'], run: approve,
  },
  evidence: {
    usage: 'evidence <feature> <check> --verdict <verdict> [--source <glob>...] [--report <path>] --by <role>[:<agent-id>]',
    about: 'Records the result of a check', args: [2, 2],
    options: { verdict: 'text', source: 'list', report: 'text', by: 'text' }, required: ['verdict', 'by'], run: recordEvidence,
  },
  finding: {
    usage: 'finding <feature> --severity <severity> --nodes <ids> --evidence <text> --recommendation <text>\n'
      + '      finding <feature> --id <finding-id> --status fixed|wont-fix',
    about: 'Records a finding, or that it was dealt with', args: [1, 1],
    options: { severity: 'text', nodes: 'list', evidence: 'text', recommendation: 'text', id: 'text', status: 'text' },
    run: recordFinding,
  },
  check: {
    usage: 'check --base <ref> [--approvers <names>]', about: 'Checks the commits since <ref>, for CI', args: [0, 0],
    options: { base: 'text', approvers: 'list' }, required: ['base'], run: require('./lib/check.cjs').checkCommand,
  },
};

const help = () => [
  'ux <command>. Every command here runs as an agent: only a person can approve, by typing /ux-superpowers:approve <code>.',
  ...Object.values(COMMANDS).flatMap(({ usage, about }) => ['', `  ux ${usage}`, `      ${about}`]),
  '',
  `Run it as: ${uxCommand('<command>')}`,
  'Exit codes: 0 done, 1 a rule is not met, 2 wrong usage or a project that cannot be read.',
];

function requireOptions(options, names) {
  const missing = names.find((name) => (Array.isArray(options[name]) ? options[name].every(isBlank) : isBlank(options[name])));
  if (missing) throw misuse(`--${missing} is missing`);
}

/** Positional arguments and options. Values after a list option belong to it until the next option. */
function parse({ args: [fewest, most], options: types = {}, required = [] }, argv) {
  const { values, tokens } = parseArgs({
    args: argv,
    allowPositionals: true,
    tokens: true,
    options: Object.fromEntries(Object.entries(types).map(([name, type]) =>
      [name, { type: type === 'flag' ? 'boolean' : 'string', multiple: type === 'list' }])),
  });
  const args = [];
  let target = args;
  for (const token of tokens) {
    if (token.kind === 'positional') target.push(token.value);
    else target = types[token.name] === 'list' ? values[token.name] : args;
  }
  if (args.length < fewest) throw misuse('An argument is missing');
  if (args.length > most) throw misuse(`"${args[most]}" is one argument too many`);
  requireOptions(values, required);
  return { args, options: values };
}

/** Runs one command. Returns {lines, exitCode}. */
function main([name, ...argv], cwd) {
  if (['help', '--help', '-h'].includes(name)) return { lines: help(), exitCode: 0 };
  if (name === undefined) throw misuse(help().join('\n'));
  if (!Object.hasOwn(COMMANDS, name)) {
    throw misuse(`There is no command "${name}". Use one of ${Object.keys(COMMANDS).join(', ')}. See ${uxCommand('help')}`);
  }
  const command = COMMANDS[name];
  let parsed;
  try {
    parsed = parse(command, argv);
  } catch (error) {
    throw misuse(`${error.message}\nUsage: ${uxCommand(command.usage)}`);
  }
  const root = findRoot(cwd);
  if (!root && !command.withoutProject) {
    throw misuse(`There is no UX Superpowers project in ${cwd} or above it. `
      + `Create one with "ux init" in the project folder: ${uxCommand('init')}`);
  }
  const result = command.run({ root, cwd, ...parsed });
  return Array.isArray(result) ? { lines: result, exitCode: 0 } : result;
}

try {
  const { lines, exitCode } = main(process.argv.slice(2), process.cwd());
  process.stdout.write(`${lines.join('\n')}\n`);
  process.exitCode = exitCode;
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  // Without an exit code of its own it is a file that could not be read or written.
  process.exitCode = error.exitCode ?? 2;
}
