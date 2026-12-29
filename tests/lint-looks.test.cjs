'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { lint } = require('../scripts/lib/lint.cjs');
const { makeFeature } = require('./helpers.cjs');

const PERSONALITY = 'docs/ux-superpowers/project/personality.md';
const FONT = 'body { font-family: "Avenir Next", sans-serif; }\n';

/** What the rule says about a prototype with this CSS. */
function looks(t, css, { changeType, personality, direction, files = {} } = {}) {
  const f = makeFeature({ changeType });
  t.after(f.cleanup);
  f.write('prototype/pay.html', `<style>\n${css}\n</style>\n`);
  if (personality) f.write(PERSONALITY, personality);
  if (direction) f.editNode('design.json', 'PROTO-pay-aaaa', { direction });
  for (const [file, text] of Object.entries(files)) f.write(file, text);
  return lint(f.root, f.slug).filter(({ rule }) => rule === 'looks');
}
const sizes = (count, unit = 'px') => FONT + Array.from({ length: count }, (_, i) => `.s${i} { font-size: ${unit === 'px' ? 12 + i : (12 + i) / 16}${unit}; }`).join('\n');

test('six text sizes are fine, and a seventh is a note that lists them', (t) => {
  assert.deepEqual(looks(t, sizes(6)), []);
  const [{ id, file, severity, message }, ...others] = looks(t, sizes(7));
  assert.deepEqual([id, file, severity, others], ['PROTO-pay-aaaa', 'prototype/pay.html', 'note', []]);
  assert.match(message, /7 text sizes.*12px, 13px, 14px, 15px, 16px, 17px, 18px/);
});

test('one size in several notations counts once, and what is relative to its surroundings does not count', (t) => {
  const same = '.a { font-size: 1rem } .b { font-size: 16px } .c { font: 700 16px/1.2 "Avenir Next" } .d { font-size: 12pt } .e { font: italic 1rem "Avenir Next" }';
  const relative = '.f { font-size: 1.2em } .g { font-size: 90% } .h { font: inherit } .i { font-size: smaller } .j { font-size: inherit }';
  assert.deepEqual(looks(t, `${sizes(6)}\n${same}\n${relative}`), []);
});

test('variables are followed, and the bar of the prototype is left out', (t) => {
  const css = `:root { --big: 40px; --title: var(--big); }\n${sizes(5)}\n.a { font-size: var(--title); } .b { font-size: var(--big); }`;
  assert.deepEqual(looks(t, `${css}\n.tool { font: 11px system-ui; } .tool a { font-size: 9px; }`), []);
  assert.match(looks(t, `${css}\n.c { font-size: clamp(1rem, 4vw, 3rem); }`)[0].message, /7 text sizes/);
});

test('a default typeface without a reason is a note, once for each', (t) => {
  for (const [css, name] of [['body { font-family: Inter, sans-serif; }', 'Inter'], ["p { font: 400 1rem/1.5 'Roboto', Arial; }", 'Roboto'],
    [':root { --f: system-ui, sans-serif; } p { font-family: var(--f); } a { font-family: var(--f); }', 'system-ui'], ['p { font-family: sans-serif }', 'sans-serif']]) {
    const found = looks(t, css);
    assert.deepEqual(found.map(({ severity }) => severity), ['note'], css);
    assert.match(found[0].message, new RegExp(`^uses ${name}`));
    assert.match(found[0].message, /personality\.md/);
  }
});

test('a page that names no typeface gets a note too', (t) => {
  assert.match(looks(t, 'p { color: red; }')[0].message, /names no typeface/);
});

test('a reason in personality.md, in the direction or in the existing code settles it', (t) => {
  const css = 'body { font-family: Inter, sans-serif; }';
  assert.deepEqual(looks(t, css, { personality: '# Look\n\nInter, because the brand has used it on every invoice since 2019.\n' }), []);
  assert.deepEqual(looks(t, css, { direction: { inherits: 'inter from src/base.css' } }), []);
  assert.deepEqual(looks(t, css, { files: { 'src/base.css': 'body { font-family: "Inter"; }' } }), []);
  // Neither "pointer" in the code nor "Internal" in a sentence is this typeface.
  assert.equal(looks(t, css, { files: { 'src/base.css': 'a { cursor: pointer; }' } }).length, 1);
  assert.equal(looks(t, css, { personality: '# Look\n\nInternal tools are quiet.\n' }).length, 1);
});

test('a typeface or color that was turned down has no reason', (t) => {
  const css = 'body { font-family: Inter, sans-serif; color: #6366f1; }';
  for (const personality of ['Turned down: Roboto, Inter and #6366f1.', 'Turned down: a handwritten one,\nand Inter, #6366f1.', '## Turned down\n\n- Inter\n- #6366f1\n',
    'We use Avenir instead of Inter, and never #6366f1.', 'Inter was turned down. So was #6366f1, which was rejected.']) {
    assert.equal(looks(t, css, { personality }).length, 2, personality);
  }
  assert.equal(looks(t, css, { direction: { font: 'Avenir', turnedDown: 'Inter, #6366f1' } }).length, 2);
  const chosen = '## Turned down\n\n- Roboto\n\n## Look\n\nInter, because it is not loud. #6366f1 is the color of the van.';
  assert.deepEqual(looks(t, css, { personality: chosen }), []);
});

test('a palette that every kit starts with is a note, in every notation, until somebody gives a reason', (t) => {
  for (const color of ['#6366f1', 'rgb(99, 102, 241)', 'oklch(0.585 0.233 277.117)', '#0d6efd']) {
    const css = `${FONT}:root { --action: ${color}; }`;
    const [{ severity, message, line }, ...others] = looks(t, css);
    assert.deepEqual([severity, line, others], ['note', 3, []], color);
    assert.match(message, /Tailwind|Bootstrap/);
    assert.deepEqual(looks(t, css, { personality: `The action color is ${color}, from the van of the shop.\n` }), []);
  }
  assert.deepEqual(looks(t, `${FONT}:root { --action: #5b52d6; }`), []);
});

test('work in which nobody signs a look gets no note', (t) => {
  for (const changeType of ['bugfix', 'refactor', 'emergency', 'audit']) assert.deepEqual(looks(t, `${sizes(9)}\np { font-family: Inter }`, { changeType }), [], changeType);
});

test('a prototype without CSS, an odd font and an endless variable break nothing', (t) => {
  assert.deepEqual(looks(t, `${FONT}:root { --a: var(--b); --b: var(--a); }\np { font-size: var(--a); font-family: var(--a); }\nq { font: var(--none); }\nb { font: ; }`), []);
  assert.deepEqual(looks(t, `${FONT}p { font-size: ${'var(--a) '.repeat(2000)}; } :root { --a: var(--a) var(--a) var(--a); }`), []);
});
