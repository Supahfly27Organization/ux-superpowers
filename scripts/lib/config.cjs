'use strict';

const fs = require('node:fs');
const { explainPattern, layout } = require('./paths.cjs');
const { validate } = require('./schema.cjs');
const schema = require('../../schemas/config.schema.json');

const DEFAULTS = {
  schema: 'ux/config@1',
  enforcement: 'warn',
  modules: ['ux', 'frontend'],
  ui: { include: [], exclude: ['**/*.test.*', '**/*.spec.*', '**/*.stories.*'], unknown: 'warn' },
  approvals: {
    brief: 'human',
    structure: 'human',
    design: 'human',
    handoff: 'agent',
    verified: 'computed',
    releaseAssurance: 'local-prompt',
    neverWaive: [],
  },
  retries: { stopBlocks: 2 },
};

/** Objects are merged key by key; every other value, arrays included, replaces the default. */
function merge(base, over) {
  const result = structuredClone(base);
  for (const [key, value] of Object.entries(over)) {
    const nested = typeof result[key] === 'object' && !Array.isArray(result[key]);
    result[key] = nested ? merge(result[key], value) : value;
  }
  return result;
}

const fallback = (errors) => ({
  config: structuredClone(DEFAULTS),
  errors: errors.map((error) => `config.json: ${error}`),
});

/** The project config over the defaults. An invalid file gives the defaults plus errors. */
function loadConfig(root) {
  let own;
  try {
    own = JSON.parse(fs.readFileSync(layout(root).config, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    return error.code === 'ENOENT' ? { config: structuredClone(DEFAULTS), errors: [] } : fallback([error.message]);
  }
  // The validator does not quote values, and here the wrong name is what the person has to find.
  const errors = validate(schema, own).map((error) => error.replace(/^(\/approvals\/neverWaive\/(\d+): )/,
    (found, start, index) => `${start}${JSON.stringify(own.approvals.neverWaive[index])} is not known, it `));
  // The validator has no minimum keyword.
  if (!errors.length && own.retries?.stopBlocks < 0) errors.push('/retries/stopBlocks: must be 0 or more');
  if (!errors.length) {
    for (const name of ['include', 'exclude']) {
      (own.ui?.[name] ?? []).forEach((glob, i) => {
        const problem = explainPattern(glob, `ui.${name}`);
        if (problem) errors.push(`/ui/${name}/${i}: ${problem}`);
      });
    }
  }
  return errors.length ? fallback(errors) : { config: merge(DEFAULTS, own), errors };
}

module.exports = { loadConfig };
