'use strict';

const { ARCHITECTURE_FILE, PROJECT, hashProjectFile, loadFeature } = require('../lib/artifacts.cjs');
const { loadConfig } = require('../lib/config.cjs');
const { deriveFeature, deriveProject } = require('../lib/derive.cjs');
const { featureNames, findLogProblem } = require('../lib/events.cjs');
const { REPAIRS, isAudit, isSettled, leftFindings, openCriticalFindings, openOtherFindings, shownCheckpoints } = require('../lib/gates.cjs');
const { availableSkillFor, usableSkill } = require('../lib/next-skill.cjs');
const { CI_GUIDE, describeUnmatched, findFiles, toRel, unmatchedEntries, uxCommand } = require('../lib/paths.cjs');
const { NAMES, readPending } = require('../lib/requests.cjs');
const {
  LEFT_FINDINGS, bullets, describeFinding, describeLeftFinding, describeNeeds, isOpenToAgents, isSettledByApproval, isWaiverNote,
  misuse, readFolder,
} = require('../lib/support.cjs');
const { cleanText } = require('../lib/text.cjs');
const { findUnwritten } = require('../lib/unwritten.cjs');
const { outdatedPages } = require('./render.cjs');

const CONFIG_FILE = 'docs/ux-superpowers/config.json';
const SYSTEM_PAGE = 'docs/ux-superpowers/project/system.html';

// Longer than usual, because these sentences are ours and only quote text from outside.
const cleanSentences = (texts) => texts.map((text) => cleanText(text, 600));

/** The findings of a feature or the project: the open ones by severity, and those that were left as they are. */
function findingsOf(root, { feature }) {
  const findings = readFolder(root, feature, 'findings').map(({ data }) => data);
  return { open: [...openCriticalFindings(findings), ...openOtherFindings(findings)], left: leftFindings(findings) };
}

/** What is left to do when every checkpoint has passed. */
function nextWithoutCheckpoint(status, { root, isOverview }) {
  const details = uxCommand(`status ${status.feature}`);
  if (status.invalid.length) return `repair the files above, then ${details}`;
  const { open, left } = status.feature === PROJECT ? { open: [], left: [] } : findingsOf(root, status);
  if (!open.length) {
    if (!left.length) return 'nothing is open';
    return isOverview ? `nothing is open, but findings were left as they are: ${details}`
      : 'nothing is open, apart from the findings that were left as they are';
  }
  if (isOverview) return `see the open findings: ${details}`;
  const fixed = uxCommand(`finding ${status.feature} --id <finding-id> --status fixed`);
  if (isAudit(status.changeType)) {
    return 'tell the person the open findings above, and propose the work that solves them. An audit corrects nothing. '
      + `Once later work has solved one: ${fixed}`;
  }
  return `settle the open findings above. For each one: ${fixed}`;
}

/** The step for a check that is open. `isUnbuilt` says that files of the components do not exist yet. */
function runCheck({ root, config }, { feature, checkpoints }, need, more = '') {
  const nodes = [...loadFeature(root, feature).nodes.values()].filter(({ scope }) => scope === 'feature');
  const report = need.id === 'ux-verification' && nodes.some(({ kind }) => kind === 'AC') ? ' --tool playwright --report <path>' : '';
  const record = uxCommand(`evidence ${feature} ${need.id}${report} --verdict <verdict> --by <role>:<agent-id>`);
  const run = `run ${need.id}, then ${record}${more}`;
  const files = nodes.flatMap(({ kind, data }) => (kind === 'PCMP' ? data.files ?? [] : []));
  const isAfterHandoff = ['passed', 'waived'].includes(checkpoints.handoff.status) && files.length > 0;
  if (need.id !== 'engineering-tests' || !isAfterHandoff) return { text: run, need };

  const missing = files.filter((file) => !hashProjectFile(root, file));
  if (missing.length) {
    const others = missing.length > 1 ? ` and ${missing.length - 1} more of its files do` : ' does';
    // Nobody can see here which plugins are installed.
    const text = `write the code of the handoff. ${cleanText(missing[0])}${others} not exist yet. `
      + `If Superpowers is installed, follow its plan, or start one with superpowers:brainstorming. Then ${record}`;
    return { text, need, isUnbuilt: true };
  }
  if (readFolder(root, feature, 'evidence').some(({ data }) => data.check === need.id)) return { text: run, need };
  // Files that exist do not show whether they are changed yet. So the way to do it stands inside of the condition: a plan may be finished.
  const skill = usableSkill('design-to-code', config.modules);
  const how = [...(skill ? [skill] : []), 'if Superpowers is installed, by its plan, which superpowers:brainstorming starts'].join('; ');
  return { text: `write what the handoff changes in the code, if that is not done yet (${how}). Then ${run}`, need };
}

/**
 * What a new product needs before its structure is signed, as {text, skill}, or null. The look is tried on the drafted screens, and
 * `foundation` with the look, the system and the architecture is signed first, because the screens use its components.
 * A foundation that was signed without the page of its system stays signed, so nobody is asked for the page then.
 */
function beforeStructure({ root, project, config: { modules } }) {
  const has = (pattern) => Object.keys(project.nodes).some((id) => pattern.test(id));
  const hasSystem = has(/^(?:TOK|CMP)-/);
  const hasPage = isSettled(project.checkpoints.foundation) || hashProjectFile(root, SYSTEM_PAGE) !== null;
  const steps = [
    { isMissing: !hasSystem && !has(/^DOC-personality-/), skill: 'visual-design', text: 'choose the look on the hardest of these screens' },
    { isMissing: !hasSystem, skill: 'design-system', text: 'once personality.md names the choice of the person, write down the tokens and components of that look' },
    { isMissing: !hasPage, skill: 'design-system', text: 'make project/system.html, the page that shows all tokens and components' },
    { isMissing: !has(/^DOC-frontend-architecture-/), skill: 'frontend-architecture', text: `write project/${ARCHITECTURE_FILE}` },
  ];
  const step = steps.find(({ isMissing, skill }) => isMissing && usableSkill(skill, modules));
  return step ? { text: `${step.text}, before anybody signs the structure`, skill: step.skill } : null;
}

/**
 * The next thing to do for a feature or the project, as one sentence in `text`. `need` is the open point
 * that it is about, if there is one, and `skill` the skill where no point stands for it. `view` holds what is the same for all of them: the root, the status of
 * the project, the pending requests, the config and its errors, and whether this is the overview, which
 * does not say what is missing.
 */
function nextStep(status, view) {
  const { root, project, pending, configErrors, isOverview } = view;
  const owner = status.feature;
  // Without the policy nobody knows who may sign what.
  if (configErrors.length) {
    return { text: `repair ${CONFIG_FILE}, then ${uxCommand(isOverview ? 'status' : `status ${owner}`)}` };
  }
  const open = Object.keys(status.checkpoints).find((name) => !isSettled(status.checkpoints[name]));
  if (!open && status.owed.length) {
    return runCheck(view, status, status.checkpoints.verified.needs.find(({ kind, id }) => kind === 'check' && id === status.owed[0]));
  }
  if (!open) return { text: nextWithoutCheckpoint(status, view) };

  const requests = pending.filter(({ feature, checkpoint }) => feature === owner && checkpoint === open);
  if (requests.length) {
    const shown = requests.map(({ code, kind }) => `${uxCommand(`show ${code}`)} (${NAMES[kind]})`);
    return { text: `a person decides. Print the open request again and show it: ${shown.join(' or ')}` };
  }

  const { status: state, needs } = status.checkpoints[open];
  const ask = uxCommand(`request ${owner} ${open}`);
  if (state === 'rejected') return { text: `change what was rejected, or ask a person to override the rejection: ${ask}` };
  const rest = needs.filter((need) => !isSettledByApproval(need) && !isWaiverNote(need, open));
  const isFoundationOpen = owner !== PROJECT && !isSettled(project.checkpoints.foundation);
  const isShared = (id) => Object.hasOwn(project.nodes, id ?? '') && project.nodes[id] !== 'approved';
  // What the feature itself lacks, apart from what waits for the shared files.
  const own = isFoundationOpen ? rest.filter(({ id, waitsFor = [] }) => ![id, ...waitsFor].some(isShared)) : rest;
  const isNewProduct = open === 'structure' && status.changeType === 'greenfield';
  if (isNewProduct && !own.length) {
    const step = beforeStructure(view);
    if (step) return step;
    if (isFoundationOpen) return nextStep(project, view);
  }
  if (!rest.length) return { text: isOpenToAgents(root, open) ? uxCommand(`approve ${owner} ${open} --by <role>`) : ask };

  // The look of a new product is tried on its drafted screens, so there the draft is completed first.
  if (own.length < rest.length && !isNewProduct) return nextStep(project, view);
  if (rest[0].kind === 'check') {
    const retire = state === 'stale' && REPAIRS.includes(status.changeType)
      ? `. If this fix is finished and other work claims its files, remove docs/ux-superpowers/features/${owner}/ instead: see ${CI_GUIDE}`
      : '';
    return runCheck(view, status, rest[0], retire);
  }
  const details = uxCommand(`status ${owner}`);
  return { text: isOverview ? `see what is open: ${details}` : `settle the points above, then ${details}`, need: own[0] };
}

/** The next step and the skill for it, or null when no skill that can be used here settles it. */
function findNext(status, view) {
  const { text, need, isUnbuilt, skill = null } = nextStep(status, view);
  const { changeType } = status;
  return { text, skill: need ? availableSkillFor(need, { changeType, isUnbuilt, modules: view.config.modules }) : skill };
}

function describeNext(status, view) {
  const { text, skill } = findNext(status, view);
  return [`Next: ${text}`, ...(skill ? [`Skill: ${skill}`] : [])];
}

/** What a skill would write and nobody has written, as long as no person is asked to sign without it. */
function unwrittenFor(status, { root, config, pending }) {
  if (status.feature === PROJECT || pending.some(({ feature }) => feature === status.feature)) return [];
  return findUnwritten(status, loadFeature(root, status.feature).nodes, config.modules);
}

function describeStatus(status, view) {
  const { root, configErrors } = view;
  const isProject = status.feature === PROJECT;
  const title = isProject ? '' : cleanText(loadFeature(root, status.feature).feature?.title);
  const lines = [isProject ? 'Project' : `${cleanText(status.feature)} (${status.changeType})${title && `: ${title}`}`];
  for (const [name, { status: state, needs }] of shownCheckpoints(status)) {
    lines.push(`  ${name.padEnd(10)} ${state}`);
    // A blocked checkpoint waits for the one above it, so its own list can wait too. A waived one needs nothing.
    if (['blocked', 'waived'].includes(state)) continue;
    lines.push(...bullets(describeNeeds(needs), '    '));
  }
  const problems = status.problems.filter((text) => !configErrors.includes(text));
  if (problems.length) lines.push('Problems:', ...bullets(cleanSentences(problems)));
  const { open, left } = findingsOf(root, status);
  if (open.length) lines.push('Open findings:', ...bullets(open.map(describeFinding)));
  if (left.length) lines.push(LEFT_FINDINGS, ...bullets(left.map(describeLeftFinding)));
  if (status.owed.length) lines.push(`Owed while the exception holds: ${status.owed.join(', ')}`);
  const unwritten = unwrittenFor(status, view);
  if (unwritten.length) {
    lines.push('Not written yet. No checkpoint asks for it, so write it, or leave it out on purpose:',
      ...bullets(unwritten.map(({ what, skill }) => `${what} (skill ${skill})`)));
  }
  const pages = isProject ? [] : outdatedPages(root, status.feature);
  if (pages.length) lines.push(`Out of date: ${pages.join(' and ')}. Write what the files say now: ${uxCommand(`render ${status.feature}`)}`);
  return [...lines, ...describeNext(status, view)];
}

function summarize(status, view) {
  const states = shownCheckpoints(status).map(([name, { status: state }]) => `${name} ${state}`);
  const name = status.feature === PROJECT ? 'Project' : `${cleanText(status.feature)} (${status.changeType})`;
  return [`${name}: ${states.join(', ')}`, ...describeNext(status, view).map((line) => `  ${line}`)];
}

/** What to say about one entry of ui.include: nothing when it matches a file in the project. */
function describeEntry(root, entry) {
  try {
    const isUnmatched = unmatchedEntries(root, [entry], (glob) => findFiles(root, glob)).length > 0;
    return isUnmatched ? [`${CONFIG_FILE}: ${describeUnmatched(entry)}`] : [];
  } catch (error) {
    if (!error.syscall) throw error; // Only the file system may stand in the way; anything else is a fault of ours.
    return [`${CONFIG_FILE}: ui.include ${JSON.stringify(entry)} could not be checked: ${toRel(root, error.path)} cannot `
      + `be read (${error.code}). Repair or remove it, or give access to it, then run: ${uxCommand('status')}`];
  }
}

/** What has to be put right before the rest can be relied on, with an empty line after each part. */
function describeDamage(root, { config, errors }, statuses) {
  const files = new Set(statuses.flatMap(({ invalid }) => invalid.map(({ file, message }) => `${file}: ${message}`)));
  const lines = [];
  if (errors.length) {
    lines.push('The config is invalid, so the defaults apply: no file counts as UI, no edit is checked and no agent can '
      + 'approve. To repair:', ...bullets(cleanSentences(errors)), '');
  } else if (!config.ui.include.length) {
    lines.push(`ui.include in ${CONFIG_FILE} is empty, so no file counts as UI and no edit is checked.`, '');
  } else {
    const unmatched = config.ui.include.flatMap((entry) => describeEntry(root, entry));
    if (unmatched.length) lines.push(...cleanSentences(unmatched), '');
  }
  const { problem } = readPending(root);
  if (problem) files.add(`${problem.file}: ${problem.message}`);
  if (files.size) lines.push('Files to repair:', ...bullets(cleanSentences([...files])), '');
  const logProblem = findLogProblem(root);
  if (logProblem) lines.push(...cleanSentences([logProblem.message]), '');
  return lines;
}

function showStatus({ root, args: [owner], options: { json } }) {
  const names = featureNames(root);
  if (owner !== undefined && owner !== PROJECT && !names.includes(owner)) {
    throw misuse(`There is no feature "${cleanText(owner)}". Use one of: ${[PROJECT, ...names].join(', ')}`);
  }
  const project = deriveProject(root);
  const settings = loadConfig(root);
  const viewOf = (isOverview) =>
    ({ root, project, pending: readPending(root).pending, config: settings.config, configErrors: settings.errors, isOverview });
  const toData = (status, view) => ({ ...status, findings: findingsOf(root, status), skill: findNext(status, view).skill, unwritten: unwrittenFor(status, view) });
  if (owner !== undefined) {
    const status = owner === PROJECT ? project : deriveFeature(root, owner);
    const view = viewOf(false);
    if (json) return [JSON.stringify(toData(status, view), null, 2)];
    return [...describeDamage(root, settings, [status]), ...describeStatus(status, view)];
  }
  const features = names.map((name) => deriveFeature(root, name));
  const view = viewOf(true);
  if (json) {
    return [JSON.stringify({ project: toData(project, view), features: features.map((status) => toData(status, view)) }, null, 2)];
  }
  const lines = [project, ...features].flatMap((status) => summarize(status, view));
  if (!features.length) {
    lines.push(`There are no features yet. Create one: ${uxCommand('feature <slug> --title <title> --type <type>')}`);
  }
  return [...describeDamage(root, settings, [project, ...features]), ...lines, `Details: ${uxCommand('status <feature>')}`];
}

module.exports = { showStatus };
