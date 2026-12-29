'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { findUnknownColors } = require('../scripts/lib/browser-colors.cjs');
const { makeFeature, makeNode } = require('./helpers.cjs');

/** Stands in for a page of Playwright: `seen` is what the function that runs in the browser returns. */
const pageWith = (seen) => ({ evaluate: async () => seen });
const at = (element, property, value) => ({ element, property, value });

function setup(t) {
  const feature = makeFeature();
  t.after(feature.cleanup);
  feature.addNodes('tokens.json', [
    makeNode('TOK-brand-aaaa', [], { name: '--brand', value: '#0a7d4f' }),
    makeNode('TOK-lift-aaaa', [], { name: '--lift', value: '0 2px 4px rgba(10, 20, 30, 0.25)' }),
  ], 'project');
  return feature;
}

test('a color that no token has is named with its element, property and value', async (t) => {
  const { root } = setup(t);
  const page = pageWith([
    at('button.pay', 'background-color', 'rgb(10, 125, 79)'),
    at('button.pay', 'border-color', 'rgb(0, 0, 255)'),
    at('p#total', 'color', 'rgb(0, 0, 255)'),
  ]);
  assert.deepEqual(await findUnknownColors(page, { root, feature: 'checkout' }), [
    { element: 'button.pay', property: 'border-color', value: 'rgb(0, 0, 255)', count: 1 },
    { element: 'p#total', property: 'color', value: 'rgb(0, 0, 255)', count: 1 },
  ]);
});

test('colors in shadows and gradients are compared one by one, and a list of equal elements is one entry', async (t) => {
  const { root } = setup(t);
  const page = pageWith([
    at('li.row', 'box-shadow', 'rgba(10, 20, 30, 0.25) 0px 2px 4px 0px'),
    at('li.row', 'background-image', 'linear-gradient(rgb(10, 125, 79), rgb(1, 2, 3))'),
    at('li.row', 'background-image', 'linear-gradient(rgb(10, 125, 79), rgb(1, 2, 3))'),
  ]);
  assert.deepEqual(await findUnknownColors(page, { root, feature: 'checkout' }), [
    { element: 'li.row', property: 'background-image', value: 'rgb(1, 2, 3)', count: 2 },
  ]);
});

test('a color in a notation that cannot be read is named and not passed over', async (t) => {
  const { root } = setup(t);
  const mixed = 'color(srgb 0.1 0.2 0.3)';
  assert.deepEqual(await findUnknownColors(pageWith([at('a', 'color', mixed)]), { root, feature: 'checkout' }),
    [{ ...at('a', 'color', mixed), count: 1 }]);
});

test('without color tokens there is nothing to compare with, which is no pass', async (t) => {
  const feature = makeFeature();
  t.after(feature.cleanup);
  feature.edit('tokens.json', (data) => { data.nodes = data.nodes.filter(({ kind }) => kind !== 'TOK'); }, 'project');
  await assert.rejects(findUnknownColors(pageWith([]), { root: feature.root, feature: 'checkout' }), /no color among its TOK nodes/);
  await assert.rejects(findUnknownColors(pageWith([]), { root: feature.root, feature: 'other' }), /other/);
});

test('the skill that uses the script names it where it is', () => {
  const skill = fs.readFileSync(path.join(__dirname, '../skills/ux/ux-verification/SKILL.md'), 'utf8');
  const [, file] = /\$\{CLAUDE_PLUGIN_ROOT\}\/(\S+browser-colors\.cjs)/.exec(skill) ?? assert.fail('it is not named');
  assert.equal(path.resolve(__dirname, '..', file), require.resolve('../scripts/lib/browser-colors.cjs'));
});
