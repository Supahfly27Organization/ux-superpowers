'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { declarationsIn } = require('../scripts/lib/css.cjs');
const { lint } = require('../scripts/lib/lint.cjs');
const { readExistingTokens } = require('../scripts/lib/existing-tokens.cjs');
const { resolveToken } = require('../scripts/lib/token-values.cjs');
const { assertGrowsInProportion, makeFeature, makeNode, makeProject, nodesFile } = require('./helpers.cjs');

const UX = path.join(__dirname, '..', 'scripts', 'ux.cjs');
const color = (id, value, more = {}) => makeNode(id, [], { $type: 'color', $value: value, ...more });
const PAPER = color('TOK-paper-aaaa', '#fff', { name: '--paper' });
const INK = color('TOK-ink-aaaa', '#222', { name: '--ink' });

/** A feature with these tokens in its design, and what one rule says. */
function feature(t, tokens, { page, changeType } = {}) {
  const f = makeFeature({ changeType });
  t.after(f.cleanup);
  f.addNodes('design.json', tokens);
  if (page !== undefined) f.write('prototype/pay.html', page);
  const found = (rule, slug = f.slug) => lint(f.root, slug).filter((problem) => problem.rule === rule);
  return { ...f, found };
}
const brief = (problems) => problems.map(({ severity, message }) => `${severity} ${message}`);

// ---- Contrast of pairs

test('a pair below its limit is an error that names both colors, the value and the limit', (t) => {
  const f = feature(t, [PAPER, color('TOK-faint-aaaa', '#999', { title: 'Hints', pairs: [{ on: 'TOK-paper-aaaa', use: 'text' }] })]);
  const [{ id, file, severity, message }, ...others] = f.found('contrast');
  assert.deepEqual([id, file, severity, others], ['TOK-faint-aaaa', `${f.dir}/design.json`, 'error', []]);
  assert.match(message, /#999 on TOK-paper-aaaa \(#fff\).*2\.84.*text needs 4\.5/);
});

test('each use has its limit', (t) => {
  // #949494 has 3.03 on white, #959595 has 2.99, #767676 has 4.54 and #777 has 4.48.
  const severity = (value, use) => feature(t, [PAPER, color('TOK-a-aaaa', value, { pairs: [{ on: 'TOK-paper-aaaa', use }] })]).found('contrast')
    .map((one) => one.severity).join();
  for (const use of ['large-text', 'ui']) {
    assert.equal(severity('#949494', use), '', use);
    assert.equal(severity('#959595', use), 'error', use);
  }
  assert.equal(severity('#767676', 'text'), '');
  assert.equal(severity('#777', 'text'), 'error');
});

test('a value just below the limit is not shown as the limit', (t) => {
  const f = feature(t, [color('TOK-paper-aaaa', '#fff'), color('TOK-a-aaaa', 'rgb(119 119 118)', { pairs: [{ on: 'TOK-paper-aaaa', use: 'text' }] })]);
  assert.match(f.found('contrast')[0].message, /4\.4\d/);
});

test('colors that name another token are followed: by its ID, by its variable, and in the old field', (t) => {
  const values = ['{TOK-faint-aaaa}', 'var(--faint)'];
  for (const value of values) {
    const f = feature(t, [PAPER, color('TOK-faint-aaaa', '#999', { name: '--faint' }),
      color('TOK-hint-aaaa', value, { pairs: [{ on: 'TOK-old-aaaa', use: 'text' }] }), makeNode('TOK-old-aaaa', [], { value: 'var(--paper)' })]);
    assert.deepEqual(f.found('contrast').map(({ severity }) => severity), ['error'], value);
  }
});

test('the project checks its own tokens, and a feature only its own', (t) => {
  const f = feature(t, [color('TOK-hint-aaaa', '#aaa', { pairs: [{ on: 'TOK-wall-aaaa', use: 'text' }] })]);
  f.addNodes('tokens.json', [color('TOK-wall-aaaa', '#fff'), color('TOK-low-aaaa', '#eee', { pairs: [{ on: 'TOK-wall-aaaa', use: 'ui' }] })], 'project');
  assert.deepEqual(f.found('contrast').map(({ id }) => id), ['TOK-hint-aaaa']);
  assert.deepEqual(f.found('contrast', 'project').map(({ id }) => id), ['TOK-low-aaaa']);
});

test('a contrast that cannot be known is a note, and says why', (t) => {
  for (const [value, ground, why] of [
    ['var(--missing)', '#fff', /var\(--missing\)/],
    ['color-mix(in oklch, #000, #fff)', '#fff', /color-mix/],
    ['#000', 'linear-gradient(#fff, #eee)', /gradient/],
    ['#000', 'rgb(255 255 255 / 80%)', /transparent/],
    ['#000', '{TOK-ground-aaaa}', /itself/],
  ]) {
    const f = feature(t, [color('TOK-ground-aaaa', ground), color('TOK-a-aaaa', value, { pairs: [{ on: 'TOK-ground-aaaa', use: 'text' }] })]);
    const found = f.found('contrast');
    assert.deepEqual(found.map(({ severity }) => severity), ['note'], `${value} on ${ground}`);
    assert.match(found[0].message, why);
  }
});

test('a transparent color on a ground that is known is calculated', (t) => {
  const pairs = [{ on: 'TOK-paper-aaaa', use: 'text' }];
  assert.deepEqual(feature(t, [PAPER, color('TOK-a-aaaa', 'rgb(0 0 0 / 60%)', { pairs })]).found('contrast'), []);
  assert.equal(feature(t, [PAPER, color('TOK-a-aaaa', 'rgb(0 0 0 / 40%)', { pairs })]).found('contrast')[0].severity, 'error');
});

test('colors without any pair are one note, and only where a design is signed and the new form is used', (t) => {
  assert.deepEqual(feature(t, [PAPER, INK]).found('contrast').map(({ id, severity }) => [id, severity]), [[null, 'note']]);
  assert.deepEqual(feature(t, [PAPER, INK], { changeType: 'bugfix' }).found('contrast'), []);
  assert.deepEqual(feature(t, [makeNode('TOK-old-aaaa', [], { value: '#fff' }), makeNode('TOK-none-aaaa')]).found('contrast'), []);
});

// ---- The form of a token

test('old tokens stay as they are', (t) => {
  const old = [makeNode('TOK-a-aaaa', [], { name: '--a', value: '#fff' }), makeNode('TOK-b-aaaa', [], { value: 'var(--a), and white in the dark' }),
    makeNode('TOK-c-aaaa'), makeNode('TOK-d-aaaa', [], { value: 16 })];
  const f = feature(t, old);
  for (const rule of ['tokens', 'contrast', 'looks']) assert.deepEqual(f.found(rule).filter(({ severity }) => severity === 'error'), [], rule);
});

test('every kind of value in the new form is fine', (t) => {
  const values = [['color', { colorSpace: 'srgb', components: [0, 0.4, 0.8], hex: '#0066cc' }], ['dimension', '1rem'], ['dimension', { value: 16, unit: 'px' }],
    ['fontFamily', ['Avenir Next', 'sans-serif']], ['fontWeight', 700], ['duration', '200ms'], ['cubicBezier', [0.2, 0, 0, 1]], ['number', 1.5],
    ['shadow', '0 1px 2px {TOK-ink-aaaa}']];
  const nodes = values.map(([$type, $value], i) => makeNode(`TOK-v${'abcdefghijk'[i]}-aaaa`, [], { $type, $value }));
  assert.deepEqual(feature(t, [INK, ...nodes]).found('tokens'), []);
});

/** A token as the rules get it. */
const loaded = (node) => ({ id: node.id, kind: 'TOK', data: node });

test('a long chain of variables is followed in a time that grows with its length', async (t) => {
  const chainOf = (length, last) => {
    const nodes = Array.from({ length }, (_, i) => color(`TOK-c${i}-aaaa`, i < length - 1 ? `var(--c${i + 1})` : last, { name: `--c${i}` })).map(loaded);
    return new Map(nodes.map((node) => [node.id, node]));
  };
  const resolveAll = (nodes) => [...nodes.values()].map((node) => resolveToken(node, nodes));
  assert.deepEqual([...new Set(resolveAll(chainOf(50, '#123456')).map(({ text, reason }) => `${text} ${reason}`))], ['#123456 undefined']);
  // Each token says its own value when the chain ends in a circle, also one that only leads into it.
  assert.deepEqual(resolveAll(chainOf(4, 'var(--c2)')).map(({ text, reason }) => [text, /itself/.test(reason)]),
    [['var(--c1)', true], ['var(--c2)', true], ['var(--c3)', true], ['var(--c2)', true]]);
  assert.match(resolveAll(chainOf(4, 'var(--gone)'))[0].reason, /no token has the name of var\(--gone\)/);
  await assertGrowsInProportion(t, 'a chain of variables', (size) => {
    const nodes = chainOf(size, '#123456');
    // A new Map each time, because what was found is kept for each.
    return () => resolveAll(new Map(nodes));
  }, 800, 100);
});

test('a token that is added later is found', () => {
  const link = loaded(color('TOK-link-aaaa', 'var(--ink)', { name: '--link' }));
  const nodes = new Map([[link.id, link]]);
  assert.match(resolveToken(link, nodes).reason, /no token has the name/);
  nodes.set(INK.id, loaded(INK));
  assert.deepEqual(resolveToken(link, nodes), { text: '#222' });
});

test('a token that contradicts itself or leads nowhere is an error', (t) => {
  const pair = (more) => ({ $type: 'color', $value: '#000', pairs: [more] });
  for (const [fields, why] of [
    [{ $value: '#fff' }, /\$type/],
    [{ $type: 'color' }, /\$value/],
    [{ $type: 'color', $value: '#fff', value: '#000' }, /both/],
    [{ $type: 'color', $value: '{TOK-gone-aaaa}' }, /TOK-gone-aaaa/],
    [{ $type: 'color', $value: '{TOK-a-aaaa}' }, /itself/],
    [{ $type: 'color', $value: '#ggg' }, /#ggg/],
    [{ $type: 'colour', $value: '#fff' }, /colour/],
    [pair({ on: 'TOK-gone-aaaa', use: 'text' }), /TOK-gone-aaaa/],
    [pair({ on: 'SCR-pay-aaaa', use: 'text' }), /SCR-pay-aaaa/],
    [pair({ on: 'TOK-paper-aaaa', use: 'headline' }), /headline.*text, large-text, ui/],
    [pair({ use: 'text' }), /"on"/],
    [pair('TOK-paper-aaaa'), /"on"/],
    [{ $type: 'color', $value: '#000', pairs: { on: 'TOK-paper-aaaa', use: 'text' } }, /list/],
  ]) {
    const found = feature(t, [PAPER, makeNode('TOK-a-aaaa', [], fields)]).found('tokens');
    assert.deepEqual(found.map(({ id, severity }) => [id, severity]), [['TOK-a-aaaa', 'error']], JSON.stringify(fields));
    assert.match(found[0].message, why);
  }
});

test('a value with parts is no reference, and each part that is one is followed', (t) => {
  const found = ($type, $value) => brief(feature(t, [INK, makeNode('TOK-a-aaaa', [], { $type, $value })]).found('tokens'));
  for (const [type, value] of [
    ['typography', { fontFamily: 'Inter', fontSize: '16px' }],
    ['typography', { fontFamily: ['Inter'], fontSize: '{TOK-ink-aaaa}' }],
    ['shadow', { color: '#123456', offsetX: '0px' }],
    ['shadow', [{ color: '{TOK-ink-aaaa}', offsetX: '0px' }]],
  ]) assert.deepEqual(found(type, value), [], JSON.stringify(value));
  for (const value of [{ color: '{TOK-gone-aaaa}', blur: '2px' }, [{ color: '{TOK-gone-aaaa}' }, { color: '{TOK-gone-aaaa}' }], ['{TOK-gone-aaaa}']]) {
    const [message, ...others] = found('shadow', value);
    assert.match(message, /^error.*TOK-gone-aaaa is no token/, JSON.stringify(value));
    assert.deepEqual(others, []);
  }
});

test('a color that this rule cannot turn into numbers is no error', (t) => {
  const found = (value) => brief(feature(t, [makeNode('TOK-a-aaaa', [], { $type: 'color', $value: value })]).found('tokens'));
  for (const value of ['CanvasText', 'linktext', 'AccentColor', 'currentColor', 'light-dark(#000, #fff)', 'color(display-p3 1 0 0)']) {
    assert.deepEqual(found(value), [], value);
  }
  for (const value of ['inherit', 'redd', 'brand-500']) assert.match(found(value).join(), new RegExp(`^note "?${value}`), value);
  for (const value of ['#12', '#ggg', '#12345']) assert.match(found(value).join(), new RegExp(`^error "?${value}`), value);
});

test('strange values of the fields break no rule', (t) => {
  const odd = [null, true, 12, '', [], {}, [null], [[]], { on: null }, 'constructor'];
  const nodes = ['$type', '$value', 'value', 'name', 'pairs'].flatMap((field, i) => odd.map((value, j) =>
    makeNode(`TOK-odd${'abcde'[i]}${'abcdefghij'[j]}-aaaa`, [], { $type: 'color', $value: '#fff', [field]: value })));
  const messages = brief(lint(feature(t, nodes).root, 'checkout')).filter((text) => /could not run|cannot be used/.test(text));
  assert.deepEqual(messages, []);
});

// ---- Raw colors in a prototype

const page = (css, body = '') => `<!doctype html>\n<style>\n${css}\n</style>\n${body}\n`;

test('a raw color in a prototype that has tokens is an error at its first line, once for each color', (t) => {
  const f = feature(t, [PAPER, INK], { page: page('p { color: #222; }\na { color: red;\n  background: #FFF; }\nb { color: #222 }') });
  assert.deepEqual(f.found('tokens').map(({ id, file, line, severity }) => [id, file, line, severity]),
    [['PROTO-pay-aaaa', 'prototype/pay.html', 3, 'error'], ['PROTO-pay-aaaa', 'prototype/pay.html', 4, 'error'], ['PROTO-pay-aaaa', 'prototype/pay.html', 5, 'error']]);
  const [ink, red] = brief(f.found('tokens'));
  assert.match(ink, /#222.*line 6.*var\(--ink\)/);
  assert.match(red, /"red".*no token/);
});

test('without tokens, and in work without a signed design, nobody asks for them', (t) => {
  const css = page('p { color: #222; }');
  assert.deepEqual(feature(t, [], { page: css }).found('tokens'), []);
  assert.deepEqual(feature(t, [makeNode('TOK-gap-aaaa', [], { $type: 'dimension', $value: '1rem' })], { page: css }).found('tokens'), []);
  for (const changeType of ['bugfix', 'refactor', 'emergency', 'audit']) assert.deepEqual(feature(t, [INK], { page: css, changeType }).found('tokens'), [], changeType);
  // The old form is a token too.
  assert.equal(feature(t, [makeNode('TOK-old-aaaa', [], { value: '#222' })], { page: css }).found('tokens').length, 1);
});

test('raw colors in style attributes and in a linked file are found', (t) => {
  const f = feature(t, [INK], { page: '<p style="color: #123">x</p>\n<link rel="stylesheet" href="pay.css">\n' });
  f.editNode('design.json', 'PROTO-pay-aaaa', { files: ['prototype/pay.html', 'prototype/pay.css'] });
  f.write('prototype/pay.css', 'p { color: #456; }\n');
  assert.deepEqual(f.found('tokens').map(({ file, line }) => [file, line]), [['prototype/pay.html', 1], ['prototype/pay.css', 1]]);
});

test('what is no raw color of the design gives no error', (t) => {
  const css = `:root { --ink: #222; }
/* color: #123 */
a { color: var(--ink); background: transparent; border-color: currentColor; }
b { background: url("#456.png"); grid-area: red; animation: tan 1s; font-family: Navy; }
.tool { color: #000; background: white; } .tool a:hover, .tool b { color: #111; }
.mask { mask: linear-gradient(#000 0 0); -webkit-mask-image: linear-gradient(black, transparent); }
@media (forced-colors: active) { a { color: CanvasText; } }`;
  const f = feature(t, [INK], { page: `<!-- <style>p { color: #789 }</style> -->\n${page(css, '<script>const id = "#abc";</script>')}` });
  assert.deepEqual(f.found('tokens'), []);
});

test('a prototype counts also in a folder that is called like tests', (t) => {
  const f = feature(t, [INK], { page: '' });
  for (const folder of ['test', 'tests', 'e2e', 'fixtures']) {
    f.editNode('design.json', 'PROTO-pay-aaaa', { files: [`${folder}/pay.html`] });
    f.write(`${folder}/pay.html`, page('p { color: #f00; }'));
    assert.deepEqual(f.found('tokens').map(({ severity }) => severity), ['error'], folder);
  }
});

test('a color that nobody sees is nothing', (t) => {
  const css = 'a { background: rgb(0 0 0 / 0); color: #0000; } b { background: linear-gradient(hsl(0 0% 0% / 0%), var(--ink)); }';
  assert.deepEqual(feature(t, [INK], { page: page(css) }).found('tokens'), []);
});

test('a raw color that can be right where it stands is a note', (t) => {
  for (const [css, body, why] of [
    ['a { color: var(--ink, #f00); }', '', /fallback/],
    ['@media print { a { color: #000; } }', '', /print/],
    ['@property --k { syntax: "<color>"; inherits: false; initial-value: #f00; }', '', /initial-value/],
    ['', '<svg aria-label="Logo"><style>.cls-1 { fill: #4285f4; }</style><path class="cls-1"/></svg>', /picture/],
    ['', '<svg><path style="fill: #4285f4"/></svg>', /picture/],
    ['', '<svg><path fill="#4285f4"/></svg>', /picture/],
  ]) {
    const found = feature(t, [INK], { page: page(css, body) }).found('tokens');
    assert.deepEqual(found.map(({ severity }) => severity), ['note'], css + body);
    assert.match(found[0].message, why);
  }
  // After the picture it counts again, and a file with a drawing is one.
  const f = feature(t, [INK], { page: page('', '<svg><path/></svg>\n<p style="color: #123">x</p>') });
  assert.deepEqual(f.found('tokens').map(({ severity }) => severity), ['error']);
  f.editNode('design.json', 'PROTO-pay-aaaa', { files: ['prototype/logo.svg'] });
  f.write('prototype/logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><style>a { fill: #123; }</style></svg>');
  assert.deepEqual(f.found('tokens'), []);
});

test('a token with a value for each theme knows both colors', (t) => {
  const both = makeNode('TOK-both-aaaa', [], { name: '--both', value: { light: '#abcdef', dark: ['#123456'] } });
  const found = brief(feature(t, [both], { page: page('p { color: #abcdef; background: rgb(18 52 86); }') }).found('tokens'));
  assert.equal(found.length, 2);
  for (const message of found) assert.match(message, /^error.*var\(--both\)/);
});

test('a token is named only where its whole value is the color', (t) => {
  for (const [value, type] of [['0 1px 2px #123456'], [{ color: '#123456', offsetX: '0px' }], ['linear-gradient(#123456, #fff)', 'gradient'], [{ color: '#123456' }, 'shadow']]) {
    const token = makeNode('TOK-shadow-aaaa', [], { name: '--shadow', ...(type ? { $type: type, $value: value } : { value }) });
    const [message, ...others] = brief(feature(t, [token], { page: page('p { color: #123456; }') }).found('tokens'));
    assert.match(message, /^error.*no token has this value/, JSON.stringify(value));
    assert.deepEqual(others, []);
    // A variable with a part of it is no new color.
    assert.deepEqual(feature(t, [token], { page: page(':root { --tint: #123456; }') }).found('tokens'), []);
  }
});

test('raw colors in scripts, classes and templates of a prototype are found', (t) => {
  for (const body of ["<script>document.body.style.color = '#f00';</script>", '<p class="bg-[#f00] p-2">x</p>', '<script>el.innerHTML = `<b style="color: #f00">x</b>`;</script>',
    `<script>el.innerHTML = '<b style="color: #f00">x</b>';</script>`, `<script>el.innerHTML = "<b style='color: #f00'>x</b>";</script>`,
    '<script>el.innerHTML = "<b style=\\"color: #f00\\">x</b>";</script>', `<script>el.innerHTML = '<style>b { color: #f00 }</style>';</script>`,
    `<script>const row = '<b style="color: #f00">x</b>';</script>`, '<script>const row = () => `<b style="color: #f00">x</b>`;</script>',
    `<script>show(clean('<b style="color: #f00">x</b>'));</script>`]) {
    const found = feature(t, [INK], { page: page('', body) }).found('tokens');
    assert.deepEqual(found.map(({ line, severity }) => [line, severity]), [[5, 'error']], body);
  }
});

test('one color with one reason is one note, also at many places', (t) => {
  const f = feature(t, [INK], { page: page('a { color: var(--ink, #f00); }\nb { color: var(--ink, #f00); }') });
  assert.deepEqual(f.found('tokens').map(({ line }) => line), [3]);
  assert.match(f.found('tokens')[0].message, /line 4/);
});

test('a color of the prototype that the tokens do not know, and one mixed on the spot, are notes', (t) => {
  const f = feature(t, [INK], { page: page(':root { --ink: #222; --odd: #a1b2c3; }\n:root { --ink: #333; }\np { color: color-mix(in oklch, var(--ink), white 20%); }',
    '<svg><path fill="#d00"/></svg>') });
  const found = f.found('tokens');
  assert.deepEqual(found.map(({ line, severity }) => [line, severity]), [[3, 'note'], [4, 'note'], [5, 'note'], [7, 'note']]);
  assert.match(found[0].message, /--odd/);
  assert.match(found[1].message, /--ink is #333.*TOK-ink-aaaa.*#222/);
});

test('another value of a token for the dark is no contradiction', (t) => {
  const css = ':root { --ink: #222; }\n@media (prefers-color-scheme: dark) { :root { --ink: #eee; } }\n[data-theme=dark] { --ink: #eee; }';
  assert.deepEqual(feature(t, [INK], { page: page(css) }).found('tokens'), []);
  // The dark theme has a node of its own, with the same variable.
  const dark = color('TOK-inkdark-aaaa', '#eee', { name: '--ink' });
  for (const tokens of [[INK, dark], [dark, INK]]) assert.deepEqual(feature(t, tokens, { page: page(css) }).found('tokens'), []);
});

// ---- The code

test('a token that says something else than the code is a note with the place', (t) => {
  const f = feature(t, [], {});
  f.addNodes('tokens.json', [color('TOK-brand-aaaa', '#0b6', { name: '--brand' }), color('TOK-same-aaaa', 'rgb(0 170 85)', { name: '--same' })], 'project');
  f.write('src/base.css', ':root {\n  --brand: #0a5;\n  --same: #0a5;\n}\n');
  const [{ id, severity, message }, ...others] = f.found('tokens', 'project');
  assert.deepEqual([id, severity, others], ['TOK-brand-aaaa', 'note', []]);
  assert.match(message, /--brand is #0a5 in src\/base\.css:2/);
});

test('a token for the dark theme is compared with the dark theme of the code', (t) => {
  const f = feature(t, [], {});
  const nodes = (dark) => [color('TOK-ink-bbbb', '#222', { name: '--ink' }), color('TOK-inkdark-bbbb', dark, { name: '--ink' })];
  f.write('src/base.css', ':root { --ink: #222; }\n@media (prefers-color-scheme: dark) {\n  :root { --ink: #eee; }\n}\n');
  f.addNodes('tokens.json', nodes('#eee'), 'project');
  assert.deepEqual(f.found('tokens', 'project'), []);
  f.editNode('tokens.json', 'TOK-inkdark-bbbb', { $value: '#ccc' }, 'project');
  const [{ id, message }, ...others] = f.found('tokens', 'project');
  assert.deepEqual([id, others], ['TOK-inkdark-bbbb', []]);
  assert.match(message, /#222 in src\/base\.css:1 and #eee in src\/base\.css:3/);
});

const existing = (t, files) => {
  const project = makeProject(files);
  t.after(project.cleanup);
  return readExistingTokens(project.root);
};
const short = (tokens) => tokens.map(({ name, value }) => `${name}: ${value}`);

test('tokens are read from CSS, from @theme and from JSON files, with file and line', (t) => {
  assert.deepEqual(existing(t, {
    'src/base.css': ':root {\n  --brand: #0a5;\n  --font: "A; B", serif\n}\n',
    'src/theme.css': '@import "tailwindcss";\n@theme {\n  --color-ink: oklch(0.2 0 0); }',
    'design/tokens.json': '{\n  "color": {\n    "ink": { "$type": "color", "$value": "#111" },\n    "old": { "value": "#222" }\n  },\n  "gap": { "$value": { "value": 8, "unit": "px" } }\n}\n',
  }), [
    { name: 'color.ink', value: '#111', file: 'design/tokens.json', line: 3, where: null },
    { name: 'color.old', value: '#222', file: 'design/tokens.json', line: 4, where: null },
    { name: 'gap', value: '8px', file: 'design/tokens.json', line: 6, where: null },
    { name: '--brand', value: '#0a5', file: 'src/base.css', line: 2, where: null },
    { name: '--font', value: '"A; B", serif', file: 'src/base.css', line: 3, where: null },
    { name: '--color-ink', value: 'oklch(0.2 0 0)', file: 'src/theme.css', line: 3, where: '@theme' },
  ]);
});

test('a name that is there twice is kept twice, with where it holds', (t) => {
  const css = ':root { --ink: #111; }\n@media (prefers-color-scheme: dark) {\n  :root { --ink: #eee; }\n}\n.dark { --ink: #ddd; }\n';
  assert.deepEqual(existing(t, { 'a.css': css }).map(({ value, line, where }) => [value, line, where]),
    [['#111', 1, null], ['#eee', 3, '@media (prefers-color-scheme: dark)'], ['#ddd', 5, '.dark']]);
});

test('other places with CSS and token files', (t) => {
  assert.deepEqual(short(existing(t, {
    'a.scss': '// --no: 1;\n:root { --a: #{$brand}; --url: url(http://x.test/a;b); }\n', 'b.vue': '<template/>\n<style scoped>\n.x { --b: 2px }\n</style>\n',
    'c.less': '@c: 1; .c { --c: @c; }', 'tokens/color.json': '{ "d": { "$value": "red" } }', 'e.tokens.json': '{ "e": { "$value": ["A", "B"] } }',
  })), ['--a: #{$brand}', '--url: url(http://x.test/a;b)', '--b: 2px', '--c: @c', 'e: A, B', 'd: red']);
});

test('no installed, built, generated or own file is read, and nothing that is broken stops the rest', (t) => {
  const css = ':root { --no: 1; }';
  assert.deepEqual(short(existing(t, {
    'ok.css': ':root { --ok: 1; }', 'node_modules/x/a.css': css, 'packages/a/node_modules/x.css': css, 'dist/a.css': css, 'build/a.css': css,
    'coverage/a.css': css, '.next/a.css': css, 'a.min.css': css, 'out.css': `/**\n * Do not edit directly, this file was auto-generated.\n */\n${css}`,
    'tw.css': `/*! tailwindcss v4.1.0 | MIT License */\n${css}`, 'docs/ux-superpowers/features/a/prototype/a.css': css,
    'tokens.json': '{ "a": ', 'design-tokens.json': '[]', 'package.json': '{ "a": { "value": "no" } }', 'binary.css': Buffer.from([0, 1, 2]),
    'odd/tokens.json': '{ "__proto__": { "$value": "x" }, "a": null, "$value": 3 }',
  })).filter((one) => !one.startsWith('__proto__')), ['--ok: 1']);
});

test('a file is only taken for generated when it says so', (t) => {
  const css = ':root { --a: 1; }';
  for (const comment of ['Do not edit without asking the design team', 'Generated a lot of discussion: ask first', 'Regenerated in 2024 by hand']) {
    assert.deepEqual(short(existing(t, { 'theme.css': `/* ${comment} */\n${css}` })), ['--a: 1'], comment);
  }
  for (const comment of ['@generated', 'Do not edit directly, this file was auto-generated.', 'This file is generated from tokens.json', 'Generated by Style Dictionary',
    'Automatically generated']) {
    assert.deepEqual(short(existing(t, { 'theme.css': `/*\n * ${comment}\n */\n${css}` })), [], comment);
  }
});

test('links are not followed', (t) => {
  const outside = makeProject({ 'x.css': ':root { --no: 1; }' });
  const project = makeProject({ 'a.css': ':root { --ok: 1; }' });
  t.after(() => { project.cleanup(); outside.cleanup(); });
  fs.symlinkSync(outside.root, path.join(project.root, 'linked'), 'junction');
  assert.deepEqual(short(readExistingTokens(project.root)), ['--ok: 1']);
});

test('declarations are read as a browser reads them', () => {
  const read = (css) => [...declarationsIn(css)].map(({ name, value, line, inside }) => [name, value, line, inside.join(' | ')]);
  assert.deepEqual(read('a, b > c { color : red ; margin:0 }\n@media x {\n p { top: calc(1px +\n 2px); &:hover { left: 1px } right: 2px }\n}'), [
    ['color', 'red', 1, 'a, b > c'], ['margin', '0', 1, 'a, b > c'], ['top', 'calc(1px + 2px)', 3, '@media x | p'], ['left', '1px', 4, '@media x | p | &:hover'],
    ['right', '2px', 4, '@media x | p'],
  ]);
  assert.deepEqual(read('a { content: "}; x: y"; b: url(data:a;b,{}); /* c: d; */ --E: 1 !important'),
    [['content', '"}; x: y"', 1, 'a'], ['b', 'url(data:a;b,{})', 1, 'a'], ['--E', '1 !important', 1, 'a']]);
  assert.deepEqual(read('}} a:hover { } "x" : { : 1; ;; } @import "a";'), []);
});

test('reading grows in proportion to the size', async (t) => {
  for (const [what, part] of [['rules', 'a{--b:#fff;c:d}\n'], ['open braces', '{'], ['closed braces', '}'], ['quotes', '"'], ['comments', '/*'], ['colons', 'a:'], ['spaces', ' ']]) {
    const read = (count) => {
      const text = part.repeat(count);
      return () => [...declarationsIn(text)];
    };
    await assertGrowsInProportion(t, what, read, 20_000, 800);
  }
});

// ---- The command

test('ux tokens lists what the code has and what is there twice, and changes nothing', (t) => {
  const f = makeFeature();
  t.after(f.cleanup);
  f.write('src/base.css', ':root { --brand: #0a5; --action: rgb(0 170 85); --ink: #111; }\n.dark { --ink: #eee; }\n');
  const before = fs.readdirSync(f.root, { recursive: true }).length;
  const run = (...args) => spawnSync(process.execPath, [UX, 'tokens', ...args], { cwd: f.root, encoding: 'utf8' });
  const { status, stdout, stderr } = run();
  assert.equal(status, 0, stderr);
  assert.match(stdout, /--brand: #0a5 \(line 1\)/);
  assert.match(stdout, /--ink: #eee \(line 2, in \.dark\)/);
  assert.match(stdout, /One value with several names:\n  - #0a5: --brand, --action\n/);
  assert.match(stdout, /One name with several values:\n  - --ink: #111, #eee\n/);
  assert.deepEqual(JSON.parse(run('--json').stdout), { tokens: readExistingTokens(f.root), leftOut: [] });
  assert.equal(f.read('src/base.css').includes('--brand: #0a5'), true);
  assert.equal(fs.readdirSync(f.root, { recursive: true }).length, before);
  f.write('src/base.css', '');
  assert.match(run().stdout, /has no tokens[^]*Search the code/);
});

test('ux tokens names every file that it left out, and then never says that there are no tokens', (t) => {
  const css = ':root { --a: 1; }';
  const f = makeFeature();
  t.after(f.cleanup);
  const files = {
    'src/made.css': `/* @generated */ ${css}`, 'src/lib.min.css': css, 'src/large.css': css + ' '.repeat(1024 * 1024), 'src/tokens.json': '{ "a": ',
    'src/binary.css': Buffer.from([0, 1, 2]), 'dist/a.css': css, 'node_modules/a/a.css': css,
  };
  for (const [file, text] of Object.entries(files)) f.write(file, text);
  const run = (...args) => spawnSync(process.execPath, [UX, 'tokens', ...args], { cwd: f.root, encoding: 'utf8' }).stdout;
  const why = { 'dist/': /built/, 'src/binary.css': /no text/, 'src/large.css': /MiB/, 'src/lib.min.css': /minified/, 'src/made.css': /generated/, 'src/tokens.json': /JSON/ };
  const { tokens, leftOut } = JSON.parse(run('--json'));
  assert.deepEqual([tokens, leftOut.map(({ file }) => file).sort()], [[], Object.keys(why)]);
  for (const { file, reason } of leftOut) assert.match(reason, why[file], file);
  const text = run();
  assert.doesNotMatch(text, /has no tokens/);
  for (const file of Object.keys(why)) assert.ok(text.includes(`  - ${file}: `), file);
  f.write('src/ok.css', css);
  assert.match(run(), /--a: 1[^]*Left out[^]*src\/made\.css/);
});
