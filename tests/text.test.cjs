'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanText } = require('../scripts/lib/text.cjs');

test('outside text becomes one line', () => {
  assert.equal(cleanText('Pay\r\n\r\nOpen critical findings:\n  - none\u2028x\u2029y\u0085z\tq'), 'Pay Open critical findings: - none x y z q');
  assert.equal(cleanText('  a \u00a0\u3000 b  '), 'a b');
});

test('characters that hide or reorder text are removed', () => {
  assert.equal(cleanText('a\u001b[2Kb\u0000c\u009bd\u0007'), 'a[2Kbcd');
  assert.equal(cleanText('a\u200bb\u200dc\ufeffd\u00ade\u2060f\u3164g\u{e0041}h\ufe0fi'), 'abcdefghi');
  assert.equal(cleanText('a\u202eb\u2066c\u200fd\u061ce'), 'abcde');
  assert.equal(cleanText('a\ud800b'), 'ab');
});

test('ordinary text in any language stays as it is', () => {
  for (const text of ['Größe "wählen" – 5 €', 'お支払い方法', 'اختر طريقة الدفع', 'Pay 💳']) assert.equal(cleanText(text), text);
});

test('long text is cut with a visible mark, by whole characters', () => {
  assert.equal(cleanText('x'.repeat(300)), 'x'.repeat(300));
  assert.equal(cleanText('💳'.repeat(305)), `${'💳'.repeat(300)} [cut: 5 more characters]`);
  assert.equal(cleanText('abcdef', 4), 'abcd [cut: 2 more characters]');
});

test('values that are not text do not fail', () => {
  assert.equal(cleanText(undefined), '');
  assert.equal(cleanText(null), '');
  assert.equal(cleanText(5), '5');
});
