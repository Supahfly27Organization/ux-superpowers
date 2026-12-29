'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { colorsIn } = require('../scripts/lib/raw-colors.cjs');

const found = (text, options) => colorsIn(text, options).map((one) => one.text);

test('finds colors in every notation, at their place', () => {
  assert.deepEqual(colorsIn('1px solid #B3261E'), [{ index: 10, text: '#B3261E' }]);
  assert.deepEqual(found('#fff'), ['#fff']);
  assert.deepEqual(found('#ffff'), ['#ffff']);
  assert.deepEqual(found('#112233cc'), ['#112233cc']);
  assert.deepEqual(found('0 1px 2px rgb(0 0 0 / 20%), 0 0 1px rgba(10, 20, 30, .5)'), ['rgb(0 0 0 / 20%)', 'rgba(10, 20, 30, .5)']);
  for (const color of ['hsl(210 50% 40%)', 'hsla(210deg, 50%, 40%, 1)', 'hwb(0.5turn 0% 0%)', 'lab(50% 40 59)', 'lch(52% 72 none)',
    'oklab(.4 .1 -.1)', 'oklch(62% 0.2 29)', 'color(display-p3 1 0.5 0)', 'RGB(1,2,3)']) {
    assert.deepEqual(found(`linear-gradient(${color}, transparent)`), [color]);
  }
});

test('finds names of colors only when asked, and only as whole words', () => {
  assert.deepEqual(found('white'), []);
  assert.deepEqual(found('1px solid White', { names: true }), ['White']);
  assert.deepEqual(found('var(--red) red-ish -red my_red redder $red @red .red', { names: true }), []);
});

test('leaves alone what is no fixed color, or no color at all', () => {
  for (const text of ['currentColor', 'transparent', 'inherit', 'none', 'CanvasText', 'var(--color-ink)', 'theme(colors.red.500)',
    'rgb(var(--ink) / 50%)', 'rgb(from var(--ink) r g b / 50%)', 'rgba($ink, 0.5)', 'hsl(var(--h), 50%, 40%)', '#12', '#12345', '#1234567',
    '#fade-in', '#addition', 'a#fff', '&#169;', '#fff_x']) {
    assert.deepEqual(found(text, { names: true }), [], text);
  }
});

test('an address or a quoted text holds no color', () => {
  for (const text of ['url(/images/gold.png)', 'url(red.png) no-repeat', 'url(#fade)', 'url( "#bed" )', "url('/tan/#fff.png')", 'URL(#fff)', 'url(/red',
    'image-set("gold.png" 1x, "#fff" 2x)', 'src("red")', 'images/red/x red.png', String.raw`url(\'red.png\')`]) {
    assert.deepEqual(found(text, { names: true }), [], text);
  }
  assert.deepEqual(found('url(/tan.png) center / cover red', { names: true }), ['red']);
});

test('a long text takes no time', () => {
  for (const text of ['a.'.repeat(40_000), 'a'.repeat(80_000), '1'.repeat(80_000), `rgb(${'1'.repeat(80_000)} 2 x)`, 'url('.repeat(20_000), 'rgb('.repeat(20_000)]) {
    const start = performance.now();
    colorsIn(text, { names: true });
    const time = Math.round(performance.now() - start);
    assert.ok(time < 1000, `${text.slice(0, 10)}: ${time} ms`);
  }
});

test('a color that nobody can see is like transparent', () => {
  for (const text of ['#fff0', '#00000000', 'rgba(0, 0, 0, 0)', 'rgb(0 0 0 / 0%)', 'rgb(0 0 0 / 0.0)']) assert.deepEqual(found(text), [], text);
});

test('the color inside another function counts once', () => {
  assert.deepEqual(found('darken(#b3261e, 10%)'), ['#b3261e']);
  assert.deepEqual(found('rgba(#000, .5)'), ['#000']);
  assert.deepEqual(found('rgb(from #b3261e r g b / 50%)'), ['#b3261e']);
});
