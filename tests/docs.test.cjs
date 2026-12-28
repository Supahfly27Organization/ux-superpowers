'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { loadConfig } = require('../scripts/lib/config.cjs');
const { CHECKPOINTS } = require('../scripts/lib/gates.cjs');
const { validate } = require('../scripts/lib/schema.cjs');
const configSchema = require('../schemas/config.schema.json');
const featureSchema = require('../schemas/feature.schema.json');
const { makeProject } = require('./helpers.cjs');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
// A folder without a config gives the defaults of the code.
const DEFAULTS = loadConfig(path.join(ROOT, 'tests')).config;

/** The text under "## <title>" up to the next heading of that level. */
function section(title) {
  const found = read('docs/configuration.md').split(/^## /m).find((part) => part.startsWith(`${title}\n`));
  assert.ok(found, `there is no section "${title}"`);
  return found;
}

/** The settings of a section: what stands under each "### `key`". */
const settings = (title) => new Map(section(title).split(/^### /m).slice(1)
  .flatMap((part) => (part.startsWith('`') ? [[part.split('`')[1], part]] : [])));

/** Every setting that a schema describes, as [key, rule]. */
function leaves({ properties }, prefix = '') {
  return Object.entries(properties).flatMap(([name, rule]) => {
    const key = `${prefix}${name}`;
    if (rule.properties) return leaves(rule, `${key}.`);
    return [[key, rule], ...(rule.items?.properties ? leaves(rule.items, `${key}[].`) : [])];
  });
}

const line = (text, name) => new RegExp(`^- ${name}: (.*)$`, 'm').exec(text)?.[1];
const quoted = (text) => [...(text ?? '').matchAll(/`([^`]+)`/g)].map(([, value]) => value);
const examples = (text) => [...text.matchAll(/^```json\n([\s\S]*?)^```$/gm)].map(([, block]) => JSON.parse(block));
const valuesOf = (rule) => rule.enum ?? rule.items?.enum ?? (rule.const === undefined ? null : [rule.const]);

for (const [file, schema] of [['config.json', configSchema], ['feature.json', featureSchema]]) {
  const rules = new Map(leaves(schema));

  test(`${file}: the documented keys are those of the schema`, () => {
    assert.deepEqual([...settings(file).keys()].sort(), [...rules.keys()].sort());
  });

  test(`${file}: the allowed values are those of the schema`, () => {
    for (const [key, rule] of rules) {
      const text = settings(file).get(key);
      assert.ok(line(text, 'Allowed'), `${key} does not say what is allowed`);
      if (valuesOf(rule)) assert.deepEqual(quoted(line(text, 'Allowed')), valuesOf(rule), key);
    }
  });
}

test('config.json: the documented defaults are those of the code', () => {
  for (const [key, text] of settings('config.json')) {
    const value = key.split('.').reduce((from, name) => from[name], DEFAULTS);
    assert.deepEqual(JSON.parse(quoted(line(text, 'Default'))[0]), value, key);
  }
});

test('config.json: every setting has an example, and every example is valid', () => {
  for (const [key, text] of settings('config.json')) {
    const [example] = examples(text);
    assert.ok(example, `${key} has no example`);
    assert.notEqual(key.split('.').reduce((from, name) => from?.[name], example), undefined, `${key} is not in its example`);
  }
  for (const example of examples(section('config.json'))) assert.deepEqual(validate(configSchema, example), []);
});

test('config.json: the example of all defaults is what an empty file gives', () => {
  assert.deepEqual(examples(section('config.json'))[0], DEFAULTS);
});

test('feature.json: no setting has a default, and the example is valid', () => {
  for (const [key, text] of settings('feature.json')) assert.match(line(text, 'Default') ?? '', /^none, required/, key);
  const [example] = examples(section('feature.json'));
  assert.deepEqual(validate(featureSchema, example), []);
});

test('the names for neverWaive are those of the checkpoints and their checks', () => {
  const names = Object.entries(CHECKPOINTS).flatMap(([name, { needs }]) => [name, ...needs.flatMap((need) => need.name ?? [])]);
  const table = settings('config.json').get('approvals.neverWaive').split('\n').filter((row) => row.startsWith('| '));
  assert.deepEqual([...new Set(table.flatMap(quoted))].sort(), names.sort());
});

test('the documented form of a document ID is what the schema accepts', () => {
  const text = line(settings('feature.json').get('documents[].id'), 'Allowed');
  const ranges = [...text.matchAll(/`(\w)`–`(\w)`/g)].map(([, from, to]) => `${from}-${to}`).join('');
  assert.ok(ranges, 'the guide names no ranges of characters');
  const documented = new RegExp(`^[${ranges}]$`);
  const { pattern } = featureSchema.properties.documents.items.properties.id;
  for (const character of 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const isAccepted = new RegExp(pattern).test(`DOC-checkout-aaa${character}`);
    assert.equal(documented.test(character), isAccepted, character);
  }
  assert.ok(text.includes('four characters'));
});

test('the lowest stopBlocks in the guide is the lowest that the code takes', (t) => {
  const lowest = Number(/whole number, (\d+) or more/.exec(settings('config.json').get('retries.stopBlocks'))[1]);
  const errorsFor = (stopBlocks) => {
    const project = makeProject({ 'docs/ux-superpowers/config.json': { retries: { stopBlocks } } });
    t.after(project.cleanup);
    return loadConfig(project.root).errors.length;
  };
  assert.equal(errorsFor(lowest), 0);
  assert.equal(errorsFor(lowest - 1), 1);
});

const STOP_HOOK = path.join(ROOT, 'scripts', 'hooks', 'stop.cjs');

test('the Stop limit per feature and session is that of the hook', { skip: !fs.existsSync(STOP_HOOK) && 'no Stop hook yet' }, () => {
  const [, documented] = /at most (\d+) times per feature and session/.exec(settings('config.json').get('retries.stopBlocks'));
  const [, limit] = /^const MAX_BLOCKS = (\d+);/m.exec(read('scripts/hooks/stop.cjs'));
  assert.equal(documented, limit);
});

test('the guide says what the plugin does not promise', () => {
  const text = read('docs/configuration.md');
  assert.match(text, /a record, not proof/);
  assert.match(text, /workflow guard, not a security boundary/);
  assert.ok(text.includes('node "<plugin folder>/scripts/ux.cjs"'));
});

test('the marketplace offers this plugin from its own folder', () => {
  const marketplace = JSON.parse(read('.claude-plugin/marketplace.json'));
  const plugin = JSON.parse(read('.claude-plugin/plugin.json'));
  assert.match(marketplace.name, /^[a-z0-9][a-z0-9._-]*$/);
  assert.ok(marketplace.owner.name);
  assert.ok(marketplace.description);
  assert.equal(marketplace.owner.email, undefined);
  assert.deepEqual(marketplace.plugins.map(({ name, source }) => [name, source]), [[plugin.name, './']]);
  assert.equal(plugin.description, marketplace.plugins[0].description);
  assert.ok(read('LICENSE').includes(plugin.author.name));
  // plugin.json has these, and says which one counts if both do.
  assert.equal(marketplace.plugins[0].version, undefined);
});

test('what a code is bound to reads the same everywhere', () => {
  for (const file of ['README.md', 'skills/orchestration/using-ux-superpowers/SKILL.md', 'scripts/commands/ask.cjs']) {
    assert.match(read(file).replace(/\s+/g, ' '), /content[^.]*missing points and (?:the )?critical findings stay the same/, file);
  }
});

test('nothing of another project is shipped, as the notices say', () => {
  assert.match(read('THIRD_PARTY_NOTICES.md'), /no third-party material/);
  const manifest = JSON.parse(read('package.json'));
  for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    assert.equal(manifest[key], undefined, key);
  }
  for (const name of ['package-lock.json', 'node_modules', 'vendor', '.gitmodules']) {
    assert.ok(!fs.existsSync(path.join(ROOT, name)), `${name} exists`);
  }
});
