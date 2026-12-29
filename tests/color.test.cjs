'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { contrast, findColors, isSameColor, parseColor } = require('../scripts/lib/color.cjs');
const { assertGrowsInProportion } = require('./helpers.cjs');

const two = (number) => Math.round(number * 100) / 100;
/** The color as the numbers from 0 to 255 that a screen gets, with the alpha if there is one. */
const bytes = (text) => {
  const color = parseColor(text);
  if (!color) return color;
  const { r, g, b, alpha } = color;
  return [...[r, g, b].map((channel) => Math.round(channel * 255)), ...(alpha === 1 ? [] : [two(alpha)])];
};

test('known contrast values, in either order', () => {
  // The last three are the values that WebAIM and axe-core give.
  const known = [['#000', '#fff', 21], ['#fff', '#fff', 1], ['#767676', '#fff', 4.54], ['#777', '#fff', 4.48], ['#0000ff', '#ffffff', 8.59]];
  for (const [a, b, value] of known) {
    assert.equal(two(contrast(a, b)), value, `${a} on ${b}`);
    assert.equal(contrast(a, b), contrast(b, a));
  }
  assert.equal(contrast('#000', '#fff'), 21);
  assert.ok(contrast('#767676', '#fff') >= 4.5);
});

test('all notations of one color give the same', () => {
  const same = ['#f00', '#FF0000', '#f00f', '#ff0000ff', 'red', 'rgb(255, 0, 0)', 'rgb(255 0 0)', 'rgb(100% 0% 0% / 1)', 'RGBA(255,0,0,100%)',
    'hsl(0, 100%, 50%)', 'hsl(0deg 100% 50%)', 'hsl(1turn 100 50)', 'hsla(-360, 100%, 50%, 1)', 'hsl(400grad 100% 50%)', ' oklch(62.796% 0.25768 29.234) '];
  for (const text of same) assert.deepEqual(bytes(text), [255, 0, 0], text);
});

// Read from a canvas in Chromium.
test('the values that a browser paints', () => {
  const painted = {
    'oklch(0.7 0.15 150)': [76, 184, 106],
    'oklch(70% 37.5% 150deg)': [76, 184, 106],
    'oklch(50% none none)': [99, 99, 99],
    'hsl(210 none 40%)': [102, 102, 102],
    'rgb(none 128 255)': [0, 128, 255],
    'rgb(127.6 300 -20)': [128, 255, 0],
    'rebeccapurple': [102, 51, 153],
    'oklch(0 0.3 100)': [0, 37, 0],
    'oklch(1.2 0.3 100)': [255, 253, 0],
    '#0a58': [0, 170, 85, 0.53], // The canvas is one off here, because it stores the color multiplied with its alpha.
    'rgb(0 0 0 / none)': [0, 0, 0, 0],
    'transparent': [0, 0, 0, 0],
  };
  for (const [text, values] of Object.entries(painted)) assert.deepEqual(bytes(text), values, text);
});

test('an oklch color that no screen of this kind can show is cut to what it can', () => {
  assert.deepEqual(bytes('oklch(0.7 0.4 145)'), [0, 210, 0]);
  assert.ok(contrast('oklch(0.7 0.4 145)', '#fff') < 3);
});

test('a transparent color counts as laid over the ground, and a transparent ground is not known', () => {
  assert.equal(two(contrast('rgb(0 0 0 / 50%)', '#fff')), 3.98); // #808080 has 3.95 and #7f7f7f has 4.00.
  assert.equal(contrast('transparent', '#123'), 1);
  assert.equal(contrast('#000', 'rgb(255 255 255 / 90%)'), null);
});

test('what cannot be read gives null and never a number', () => {
  const unread = ['', 'var(--ink)', 'color-mix(in oklch, #fff, #000)', 'currentColor', 'inherit', '#ff', '#12345', '#ggg', 'rgb(1, 2)', 'rgb(1 2 3 4)',
    'rgb(10%, 20, 30)', 'rgb(1, 2 3)', 'rgb(1 2 3 / )', 'rgb(none, 1, 2)', 'hsl(10%, 20%, 30%)', 'hsl(0, 100, 50)', 'oklch(0.5, 0.1, 20)', 'oklch(0.5 0.1 20px)',
    'oklch(from red l c h)', 'rgb(calc(1 + 1) 2 3)', 'lab(50% 0 0)', 'reddish', 'constructor', '__proto__', '#fff #000', null, undefined, 12, {}];
  for (const text of unread) {
    assert.equal(parseColor(text), null, String(text));
    assert.equal(contrast(text, '#fff'), null, String(text));
    assert.equal(contrast('#fff', text), null, String(text));
  }
});

test('two notations can be the same color', () => {
  assert.ok(isSameColor('#0a5', 'rgb(0, 170, 85)'));
  assert.ok(!isSameColor('#0a5', '#0a58'));
  assert.ok(!isSameColor('#0a5', '#0a6'));
  // Without a value that can be read, only the same text is the same.
  assert.ok(isSameColor('Var(--a)', 'var(--a)'));
  assert.ok(!isSameColor('var(--a)', 'var(--b)'));
});

test('the raw colors in a CSS value are found, each with its place', () => {
  const found = (value) => findColors(value).map(({ text }) => text);
  assert.deepEqual(findColors('1px solid #FFF'), [{ text: '#FFF', index: 10, isMixed: false, isFallback: false }]);
  assert.deepEqual(found('0 1px 2px rgb(0 0 0 / 20%), 0 0 0 1px hsl(0, 0%, 50%)'), ['rgb(0 0 0 / 20%)', 'hsl(0, 0%, 50%)']);
  assert.deepEqual(found('linear-gradient(90deg, Red 0 1px, transparent 1px 4px)'), ['Red']);
  assert.deepEqual(found('lab(50% 0 0) oklab(1 0 0) color(display-p3 1 0 0) hwb(0 0% 0%) lch(1 2 3)'),
    ['lab(50% 0 0)', 'oklab(1 0 0)', 'color(display-p3 1 0 0)', 'hwb(0 0% 0%)', 'lch(1 2 3)']);
  assert.deepEqual(found('rgb(calc(1 * (2 + 3)) 0 0)'), ['rgb(calc(1 * (2 + 3)) 0 0)']);
  assert.deepEqual(findColors('var(--ink, #000)'), [{ text: '#000', index: 11, isMixed: false, isFallback: true }]);
  assert.deepEqual(findColors('color-mix(in oklch, var(--ink), white 20%)'), [{ text: 'white', index: 32, isMixed: true, isFallback: false }]);
});

test('what only looks like a color is not one', () => {
  const none = ['var(--red)', 'rgb(0 0 0 / 0)', '#0000', 'hsl(0 0% 0% / 0%)', 'currentColor', 'transparent', 'inherit', 'CanvasText', 'url(#fff)', 'url("a#fff.svg") no-repeat', '"red #fff"', "'white'", 'url(red.svg)',
    'redish', 'dark-red', 'red-100', '--red', '#12345', 'rgb(from var(--ink) r g b / 50%)', 'rgb(var(--ink-rgb) / 20%)', 'rgb(1 2 3', '1px solid'];
  for (const value of none) assert.deepEqual(findColors(value), [], value);
});

test('a long value takes no longer than in proportion', async (t) => {
  for (const [what, part] of [['colors', '#fff, '], ['open brackets', 'rgb('], ['digits', '1'], ['quotes', '"a'], ['names', 'red-']]) {
    const [small, large] = [2000, 4000].map((count) => part.repeat(count));
    await assertGrowsInProportion(t, what, () => findColors(small), () => findColors(large), 60);
    assert.equal(parseColor(`rgb(${large}`), null);
  }
});
