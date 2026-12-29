'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadFeature, loadProject } = require('../scripts/lib/artifacts.cjs');
const { hashFile } = require('../scripts/lib/hash.cjs');
const { makeFeature, makeNode, nodesFile } = require('./helpers.cjs');

function setup(t) {
  const feature = makeFeature();
  t.after(feature.cleanup);
  const load = () => loadFeature(feature.root, feature.slug);
  const own = (id) => load().nodes.get(id).own;
  return { ...feature, load, own };
}

test('a node has its content, its file and its dependencies', (t) => {
  const { load, dir } = setup(t);
  const { feature, nodes, invalid } = load();
  assert.equal(feature.changeType, 'feature');
  assert.deepEqual(invalid, []);
  const { own, ...screen } = nodes.get('SCR-pay-aaaa');
  assert.match(own, /^[0-9a-f]{64}$/);
  assert.deepEqual(screen, {
    id: 'SCR-pay-aaaa',
    kind: 'SCR',
    scope: 'feature',
    file: `${dir}/screens.json`,
    deps: ['FLOW-pay-aaaa', 'CMP-button-aaaa'],
    data: makeNode('SCR-pay-aaaa', ['FLOW-pay-aaaa', 'CMP-button-aaaa']),
  });
});

test('editorial fields, key order, line endings and a byte order mark do not change a node', (t) => {
  const { own, editNode, read, write, dir } = setup(t);
  const before = own('SCR-pay-aaaa');
  editNode('screens.json', 'SCR-pay-aaaa', { notes: 'n', rationale: ['r'], comment: { by: 'c' } });
  assert.equal(own('SCR-pay-aaaa'), before);
  const data = JSON.parse(read(`${dir}/screens.json`));
  data.nodes = data.nodes.map((node) => Object.fromEntries(Object.entries(node).reverse()));
  write(`${dir}/screens.json`, `\uFEFF${JSON.stringify(data, null, 4).replaceAll('\n', '\r\n')}`);
  assert.equal(own('SCR-pay-aaaa'), before);
});

test('every other field changes the node, also a nested field named notes', (t) => {
  const { own, editNode } = setup(t);
  const seen = new Set([own('SCR-pay-aaaa')]);
  for (const fields of [{ title: 'New' }, { states: [{ notes: 'a' }] }, { states: [{ notes: 'b' }] }]) {
    editNode('screens.json', 'SCR-pay-aaaa', fields);
    seen.add(own('SCR-pay-aaaa'));
  }
  assert.equal(seen.size, 4);
});

test('a document is a DOC node hashed by its text, wherever it is in the project', (t) => {
  const { load, own, edit, write, root } = setup(t);
  write('docs/prd.md', 'Pay by card\n');
  edit('feature.json', (data) =>
    data.documents.push({ id: 'DOC-prd-aaaa', kind: 'requirements', path: 'docs/prd.md', deps: [] }));
  const node = load().nodes.get('DOC-prd-aaaa');
  assert.equal(node.kind, 'DOC');
  assert.equal(node.data.kind, 'requirements');
  assert.equal(node.file, 'docs/prd.md');
  assert.equal(node.own, hashFile(path.join(root, 'docs/prd.md')));
  write('docs/prd.md', 'Pay by card\r\n');
  assert.equal(own('DOC-prd-aaaa'), node.own);
  write('docs/prd.md', 'Pay by invoice\n');
  assert.notEqual(own('DOC-prd-aaaa'), node.own);
});

test('a document that is missing or outside the project is invalid and not loaded', (t) => {
  const { load, edit, root } = setup(t);
  const outside = path.join(path.dirname(root), `${path.basename(root)}.md`);
  fs.writeFileSync(outside, 'secret');
  t.after(() => fs.rmSync(outside));
  for (const file of ['docs/none.md', `../${path.basename(outside)}`, outside]) {
    edit('feature.json', (data) => { data.documents[0].path = file; });
    const { nodes, invalid } = load();
    assert.equal(nodes.has('DOC-brief-aaaa'), false);
    assert.equal(invalid.length, 1);
    assert.equal(invalid[0].file, file);
  }
});

test('a prototype file is part of its node, a component file is not', (t) => {
  const { own, write, editNode } = setup(t);
  const prototype = own('PROTO-pay-aaaa');
  const component = own('PCMP-payform-aaaa');
  write('prototype/pay.html', 'new');
  write('src/PayForm.tsx', 'new');
  assert.notEqual(own('PROTO-pay-aaaa'), prototype);
  assert.equal(own('PCMP-payform-aaaa'), component);
  editNode('handoff.json', 'PCMP-payform-aaaa', { files: ['src/Other.tsx'] });
  assert.notEqual(own('PCMP-payform-aaaa'), component);
});

test('a prototype file that is missing is named in invalid', (t) => {
  const { load, root, dir } = setup(t);
  fs.rmSync(path.join(root, 'prototype/pay.html'));
  const { invalid } = load();
  assert.equal(invalid.length, 1);
  assert.equal(invalid[0].file, `${dir}/design.json`);
  assert.match(invalid[0].message, /PROTO-pay-aaaa.*prototype\/pay\.html/);
});

test('a wireframe file is part of its node', (t) => {
  const { own, load, write, addNodes, root, dir } = setup(t);
  write('wireframes/pay.html', '<p>Pay</p>\n');
  addNodes('screens.json', [makeNode('WIRE-pay-aaaa', ['SCR-pay-aaaa'], { files: ['wireframes/pay.html'] })]);
  const before = own('WIRE-pay-aaaa');
  write('wireframes/pay.html', '<p>Pay now</p>\n');
  assert.notEqual(own('WIRE-pay-aaaa'), before);
  fs.rmSync(path.join(root, 'wireframes/pay.html'));
  const { invalid } = load();
  assert.deepEqual(invalid.map(({ file }) => file), [`${dir}/screens.json`]);
  assert.match(invalid[0].message, /WIRE-pay-aaaa.*wireframes\/pay\.html/);
});

test('the personality is loaded with every feature when there is one', (t) => {
  const { root, load, write } = setup(t);
  assert.equal(load().nodes.has('DOC-personality-root'), false);
  write('docs/ux-superpowers/project/personality.md', '# Personality\n');
  for (const { nodes, invalid } of [load(), loadProject(root)]) {
    const { kind, data, scope, file } = nodes.get('DOC-personality-root');
    assert.deepEqual([kind, data.kind, scope, file], ['DOC', 'personality', 'project', 'docs/ux-superpowers/project/personality.md']);
    assert.deepEqual(invalid, []);
  }
});

test('project nodes and the frontend architecture are loaded with every feature', (t) => {
  const { root, addFeature } = setup(t);
  addFeature('refund');
  for (const slug of ['checkout', 'refund']) {
    const { nodes } = loadFeature(root, slug);
    assert.equal(nodes.get('CMP-button-aaaa').scope, 'project');
    assert.equal(nodes.get('TOK-color-aaaa').scope, 'project');
    const { kind, data, scope } = nodes.get('DOC-frontend-architecture-root');
    assert.deepEqual([kind, data.kind, scope], ['DOC', 'architecture', 'project']);
  }
});

test('broken JSON is listed in invalid with its file name, and other artifacts still load', (t) => {
  const { load, write, dir } = setup(t);
  write(`${dir}/screens.json`, '{"schema": "ux/nodes@1", "nodes": [');
  const { nodes, invalid } = load();
  assert.deepEqual(invalid.map((entry) => entry.file), [`${dir}/screens.json`]);
  assert.equal(nodes.has('SCR-pay-aaaa'), false);
  assert.equal(nodes.has('REQ-pay-aaaa'), true);
  assert.equal(nodes.has('CMP-button-aaaa'), true);
});

test('wrong types and shapes are invalid and never throw', (t) => {
  const { load, write, dir } = setup(t);
  const deep = `${'['.repeat(50_000)}${']'.repeat(50_000)}`;
  const contents = [
    '', 'null', '[]', '7', '{"schema":"ux/nodes@1"}', '{"schema":"ux/nodes@1","nodes":{}}',
    nodesFile(null), nodesFile({ ...makeNode('SCR-x-aaaa'), deps: 'REQ-pay-aaaa' }), nodesFile(makeNode('SCR-x')),
    nodesFile({ ...makeNode('SCR-x-aaaa'), kind: 'XXX' }),
    `{"schema":"ux/nodes@1","nodes":[{"id":"SCR-x-aaaa","kind":"SCR","title":"x","deps":[],"deep":${deep}}]}`,
  ];
  for (const content of contents) {
    write(`${dir}/extra.json`, content);
    const { nodes, invalid } = load();
    const label = JSON.stringify(content).slice(0, 80);
    assert.ok(invalid.length > 0 && invalid.every((entry) => entry.file === `${dir}/extra.json`), label);
    assert.equal(nodes.has('SCR-x-aaaa'), false, label);
    assert.equal(nodes.has('SCR-pay-aaaa'), true, label);
  }
});

test('a feature without a readable feature.json has no feature, but its nodes load', (t) => {
  const { load, write, dir, root } = setup(t);
  write(`${dir}/feature.json`, '{');
  assert.equal(load().feature, null);
  assert.equal(load().nodes.has('SCR-pay-aaaa'), true);
  fs.rmSync(path.join(root, dir, 'feature.json'));
  assert.deepEqual(load().invalid, [{ file: `${dir}/feature.json`, message: 'does not exist' }]);
});

test('an unknown or impossible feature name is invalid and never throws', (t) => {
  const { root } = setup(t);
  for (const slug of ['nope', '', '.', '..', '../project', 'a\\b', 'a\0b', 'project', undefined, null, 7]) {
    const { feature, invalid } = loadFeature(root, slug);
    assert.equal(feature, null, String(slug));
    assert.equal(invalid.length, 1, String(slug));
  }
});

test('the first definition of a duplicate ID is kept and both files are named', (t) => {
  const { load, write, dir } = setup(t);
  write(`${dir}/zz.json`, nodesFile(makeNode('SCR-pay-aaaa', [], { title: 'Copy' })));
  const { nodes, duplicates } = load();
  assert.equal(nodes.get('SCR-pay-aaaa').data.title, 'SCR-pay-aaaa');
  assert.deepEqual([...duplicates.keys()], ['SCR-pay-aaaa']);
  const definitions = duplicates.get('SCR-pay-aaaa');
  assert.deepEqual(definitions.map((node) => node.file), [`${dir}/screens.json`, `${dir}/zz.json`]);
  assert.equal(definitions[0], nodes.get('SCR-pay-aaaa'));
});

test('hidden files in the feature folder are ignored', (t) => {
  const { load, write, dir } = setup(t);
  write(`${dir}/._screens.json`, 'binary');
  assert.deepEqual(load().invalid, []);
});

test('a file with very many errors does not overflow the stack, and lists a limited number', (t) => {
  const { load, write, dir } = setup(t);
  write(`${dir}/extra.json`, { schema: 'ux/nodes@1', nodes: Array.from({ length: 40_000 }, () => ({})) });
  const feature = { schema: 'ux/feature@1', slug: 'checkout', title: 'x', changeType: 'feature', sources: [] };
  write(`${dir}/feature.json`, { ...feature, documents: Array.from({ length: 60_000 }, () => ({})) });
  const { invalid } = load();
  for (const name of ['extra.json', 'feature.json']) {
    const listed = invalid.filter((entry) => entry.file === `${dir}/${name}`);
    assert.ok(listed.length > 1 && listed.length < 50, `${name}: ${listed.length}`);
    assert.match(listed.at(-1).message, /\d+ more/);
  }
});

test('a slug that differs from the folder name is reported', (t) => {
  const { load, edit, dir } = setup(t);
  edit('feature.json', (data) => { data.slug = 'payment'; });
  const { invalid } = load();
  assert.deepEqual(invalid.map((entry) => entry.file), [`${dir}/feature.json`]);
  assert.match(invalid[0].message, /payment.*checkout/);
});
