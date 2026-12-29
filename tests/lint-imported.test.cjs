'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { requestDesign } = require('../scripts/lib/design-request.cjs');
const { readReturn, storeReturn } = require('../scripts/lib/design-return.cjs');
const { readRequest, readRevision } = require('../scripts/lib/design-store.cjs');
const { MAX_TEXT_BYTES, lint } = require('../scripts/lib/lint.cjs');
const { makeFeature, makeNode, makeProject } = require('./helpers.cjs');

const NAME = 'SCR-pay-aaaa--default--narrow.html';
const PAGE = '<style>p { color: #123456; font: 1rem "Avenir Next"; } b { color: #abcdef; }</style><h1>Pay</h1>\n';

/** A feature with a token, whose prototype is a design that was imported. */
function setup(t, files = { [NAME]: PAGE }) {
  const f = makeFeature();
  t.after(f.cleanup);
  const back = makeProject(files);
  t.after(back.cleanup);
  f.addNodes('design.json', [makeNode('TOK-ink-aaaa', [], { name: '--color-ink', $type: 'color', $value: '#123456' })]);
  requestDesign(f.root, f.slug);
  storeReturn(f.root, f.slug, readRequest(f.root, f.slug), readReturn(back.root), {});
  const { paths } = readRevision(f.root, f.slug, 1, 1);
  f.editNode('design.json', 'PROTO-pay-aaaa', { files: paths });
  const found = (rule) => lint(f.root, f.slug).filter((one) => one.rule === rule && one.id === 'PROTO-pay-aaaa');
  return { ...f, paths, found, change: (text) => fs.writeFileSync(path.join(f.root, paths[0]), text) };
}
const messages = (problems) => problems.map(({ severity, message }) => `${severity} ${message}`);

test('raw colors in an imported design are notes that leave the file alone', (t) => {
  const { found } = setup(t);
  const said = messages(found('tokens'));
  assert.equal(said.length, 2);
  assert.match(said[0], /^note writes the color "#123456" itself: use var\(--color-ink\).*imported design, so change nothing in it/);
  assert.match(said[1], /^note writes the color "#abcdef" itself: no token has this value.*ask the person/);
});

test('a copy of an imported design is a prototype like any other', (t) => {
  const f = setup(t);
  f.write('prototype/pay.html', PAGE);
  f.editNode('design.json', 'PROTO-pay-aaaa', { files: ['prototype/pay.html'] });
  assert.deepEqual(messages(f.found('tokens')).map((text) => [text.slice(0, 5), text.includes('imported')]), [['error', false], ['error', false]]);
});

test('an imported file that was changed gives errors again, and one says how to get it back', (t) => {
  const f = setup(t);
  f.change(PAGE.replace('Pay', 'Buy'));
  assert.deepEqual(f.found('tokens').map(({ severity }) => severity), ['error', 'error']);
  const [{ file, severity, message }, ...others] = f.found('files');
  assert.deepEqual([file, severity, others], [f.paths[0], 'error', []]);
  assert.match(message, /was changed after it was stored\. Restore it with git, or copy it to prototype\//);
});

test('a file that lies in a revision but did not come with it gives errors', (t) => {
  const f = setup(t);
  const stray = f.paths[0].replace(NAME, 'more.html');
  f.write(stray, PAGE);
  f.editNode('design.json', 'PROTO-pay-aaaa', { files: [stray] });
  assert.deepEqual(f.found('tokens').map(({ severity }) => severity), ['error', 'error']);
});

test('a revision that cannot be read is one error, and its files count as changed', (t) => {
  const f = setup(t, { [NAME]: PAGE, 'more.html': PAGE });
  const [dir] = f.paths[0].split('/files/');
  f.write(`${dir}/revision.json`, '{');
  assert.ok(f.found('tokens').every(({ severity }) => severity === 'error'));
  assert.deepEqual(f.found('files').map(({ severity }) => severity), ['error']);
  assert.match(f.found('files')[0].message, /revision\.json cannot be read.*Restore it with git/);
});

test('an imported page that is too large for the rules is a note, because nobody can split it', (t) => {
  const f = setup(t, { [NAME]: PAGE + 'x'.repeat(MAX_TEXT_BYTES) });
  const [{ severity, message }, ...others] = f.found('files');
  assert.deepEqual([severity, others], ['note', []]);
  assert.match(message, /too large.*no rule has checked it/);
});

test('only prototypes are eased: code that lists an imported file is still checked', (t) => {
  const f = setup(t, { [NAME]: PAGE + 'x'.repeat(MAX_TEXT_BYTES) });
  f.editNode('handoff.json', 'PCMP-payform-aaaa', { files: f.paths });
  const about = lint(f.root, f.slug).filter(({ rule, file }) => rule === 'files' && file === f.paths[0]);
  assert.deepEqual(about.map(({ id, severity }) => [id, severity]).sort(), [['PCMP-payform-aaaa', 'error'], ['PROTO-pay-aaaa', 'note']]);
});
