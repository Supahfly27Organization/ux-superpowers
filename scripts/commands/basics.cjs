'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { featureDir } = require('../lib/artifacts.cjs');
const { loadConfig } = require('../lib/config.cjs');
const { coversFor, deriveFeature } = require('../lib/derive.cjs');
const { allNodes, ensureLocal } = require('../lib/events.cjs');
const { findErrors } = require('../lib/lint.cjs');
const { findRoot, layout, toRel, uxCommand } = require('../lib/paths.cjs');
const { assertRequestable, openRejections } = require('../lib/requests.cjs');
const { validate } = require('../lib/schema.cjs');
const {
  assertOneOf, bullets, describeNeed, isOpenToAgents, misuse, newId, now, refusal, saveRecord,
} = require('../lib/support.cjs');
const { cleanText } = require('../lib/text.cjs');
const featureSchema = require('../../schemas/feature.schema.json');
const nodesSchema = require('../../schemas/nodes.schema.json');

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NODE_KINDS = nodesSchema.properties.nodes.items.properties.kind.enum;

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

  const describeErrors = findErrors(root, feature);
  const file = saveRecord(root, feature, 'decisions', {
    schema: 'ux/decision@1',
    decision: 'approve',
    feature,
    checkpoint,
    covers,
    approver: { type: 'agent', id: `agent:${by}`, assurance: 'none' },
    at: now(),
  });
  const { status, needs } = deriveFeature(root, feature).checkpoints[checkpoint];
  const outcome = `Approved ${checkpoint} of ${feature} as agent:${cleanText(by)}. The checkpoint is now ${status}.`;
  return [outcome, ...bullets(needs.map((need) => describeNeed(need, needs))), ...describeErrors(needs), `Record: ${file}`];
}

module.exports = { approve, createFeature, init, printId };
