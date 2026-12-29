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

/** Stands in for the browser itself: elements with only what the function that runs there reads, each with a red text color. */
function pageOf(t, elements) {
  const style = {
    display: 'inline', textDecorationLine: 'none', outlineStyle: 'none', outlineWidth: '0px', content: 'none',
    getPropertyValue: (property) => (property === 'color' ? 'rgb(255, 0, 0)' : ''),
  };
  const all = elements.map(([localName, text, fields = {}]) => ({
    localName, id: '', classList: [], childNodes: text ? [{ nodeType: 3, data: text }] : [], checkVisibility: () => true, ...fields,
  }));
  const names = ['document', 'getComputedStyle', 'NodeFilter'];
  const before = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  t.after(() => names.forEach((name, i) => (before[i] ? Object.defineProperty(globalThis, name, before[i]) : delete globalThis[name])));
  const walk = () => {
    const rest = [...all];
    return { nextNode: () => rest.shift() ?? null };
  };
  Object.assign(globalThis, { document: { createTreeWalker: walk }, getComputedStyle: () => style, NodeFilter: { SHOW_ELEMENT: 1 } });
  return { evaluate: async (run) => run() };
}

test('the text of every element counts, also where the element has a value of its own', async (t) => {
  const { root } = setup(t);
  const page = pageOf(t, [
    ['a', 'Pay'], ['button', 'Pay', { value: '' }], ['li', 'One', { value: 0 }], ['output', '12', { value: '12' }], ['data', 'Twelve', { value: '' }],
    ['input', '', { value: 'typed' }], ['textarea', '', { value: 'typed' }],
    ['select', '', { value: '', selectedOptions: [{ text: 'Choose a size' }] }],
    // Nothing to read in these.
    ['button', '', { value: 'pay' }], ['progress', '', { value: 0.5 }], ['input', '', { value: '' }], ['select', '', { value: '', selectedOptions: [] }],
  ]);
  const found = await findUnknownColors(page, { root, feature: 'checkout' });
  assert.deepEqual(found.map(({ element, property, count }) => [element, property, count]),
    ['a', 'button', 'li', 'output', 'data', 'input', 'textarea', 'select'].map((name) => [name, 'color', 1]));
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
