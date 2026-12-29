'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { lint } = require('../scripts/lib/lint.cjs');
const { assertGrowsInProportion, makeFeature, makeNode, nodesFile } = require('./helpers.cjs');

const SCREEN = 'SCR-pay-aaaa';
const FILE = 'copy.json';
const COPY = 'COPY-pay-aaaa';
const copyNode = (strings, { id = COPY, deps = [SCREEN] } = {}) => makeNode(id, deps, { strings });

/** A feature whose copy.json holds these nodes, or this text, and what the rule says about it. */
function feature(t, ...nodes) {
  const f = makeFeature();
  t.after(f.cleanup);
  const write = (content) => f.write(`${f.dir}/${FILE}`, content);
  write(typeof nodes[0] === 'string' ? nodes[0] : nodesFile(...nodes));
  const found = (slug = f.slug) => lint(f.root, slug).filter(({ rule }) => rule === 'copy');
  return { ...f, found };
}
const problemsIn = (t, strings) => feature(t, copyNode(strings)).found();
const severities = (t, strings) => problemsIn(t, strings).map(({ severity }) => severity);
/** The severity of the one problem of a text, or undefined. */
const judge = (t, text, key = 'text', more = {}) => {
  const found = severities(t, { [key]: { text, ...more } });
  assert.ok(found.length < 2, `${found.length} problems with "${text}"`);
  return found[0];
};

test('good texts have no problem', (t) => {
  assert.deepEqual(problemsIn(t, {
    title: { text: 'Pay for your order' },
    pay: { text: 'Pay {amount}', note: '{amount} is the sum with its currency, at most 9 characters: "1,250.00 €"', max: 18 },
    error: { text: 'Your bank declined the card. Nothing was charged. Try another card.' },
  }), []);
});

test('a problem names the node, its file, the key and what to do', (t) => {
  const f = feature(t, copyNode({ title: { text: ' ' } }));
  const [{ id, file, severity, message }] = f.found();
  assert.deepEqual([id, file, severity], [COPY, `${f.dir}/${FILE}`, 'error']);
  assert.match(message, /^"title" is empty: write/);
});

test('no texts at all, an empty text and one that shows nothing are errors', (t) => {
  assert.deepEqual(severities(t, {}), ['error']);
  for (const text of ['', ' \n', '\u200b']) assert.equal(judge(t, text), 'error', JSON.stringify(text));
});

test('filler is an error, and a word that can be a real one is not', (t) => {
  for (const text of ['Lorem ipsum', 'Pay now. LOREM  IPSUM dolor', 'Dolor sit amet, consectetur']) assert.equal(judge(t, text), 'error', text);
  for (const text of ['Ipsum', 'Add Ipsum Pro to your basket', 'Ver TODO', 'Todo', 'Title', 'XXL', 'Size XXX',
    'Your text here', 'Placeholder text']) {
    assert.equal(judge(t, text), undefined, text);
  }
  // Each can be meant: TODO is "all" in Spanish, XXX a size, and an editor can say "Text here".
  for (const text of ['TODO', 'TODO: ask the bank', 'TBD', 'TBD: ask the bank', 'FIXME', 'XXX', 'xxx', 'Text here', 'Text goes here', '[Insert text here]']) {
    assert.equal(judge(t, text), 'note', text);
  }
});

test('a text longer than its max is an error, counted in the characters that a person sees', (t) => {
  assert.equal(judge(t, 'Pay now', 'pay', { max: 7 }), undefined);
  assert.equal(judge(t, 'Pay now', 'pay', { max: 6 }), 'error');
  assert.match(problemsIn(t, { pay: { text: 'Pay now', max: 6 } })[0].message, /"pay" has 7 characters, but only 6 fit/);
  assert.equal(judge(t, 'Pay 👩‍👩‍👧 e\u0301', 'pay', { max: 7 }), undefined);
});

test('a max below 1 is one error, not two', (t) => {
  for (const max of [0, -3]) assert.equal(judge(t, 'Pay now', 'pay', { max }), 'error');
  assert.match(problemsIn(t, { pay: { text: 'Pay', max: 0 } })[0].message, /max.*0/);
});

// How long the value is, nobody knows here. What stands around it is always shown.
test('of a text with a placeholder, only the fixed part counts', (t) => {
  const note = '{minutes} is 30 or 60';
  assert.equal(judge(t, '{minutes} min', 'time', { note, max: 6 }), undefined);
  assert.equal(judge(t, '{minutes} minutes', 'time', { note, max: 7 }), 'error');
  assert.equal(judge(t, '{n, plural, one {# loaf} other {# loaves}} left', 'left', { note, max: 8 }), undefined);
});

test('what is not shown does not count: placeholders of any form, tags and invisible characters', (t) => {
  const note = 'x';
  for (const [text, max] of [['{ $minutes } min', 4], ['{price:.2f} EUR', 4], ['%@ left', 5], ['%.2f EUR', 4], ['%02d min', 4], ['${price} EUR', 4],
    ['%(name)s left', 5], ['Read <link>the terms</link>', 14], ['Read<br/> <0>it</0>', 7], ['Kunden\u00ADkarte', 11], ['\u2068Pay\u2069', 3], ['Hi :name', 3]]) {
    assert.equal(judge(t, text, 'x', { note, max }), undefined, text);
    assert.equal(judge(t, text, 'x', { note, max: 1 }), 'error', text);
  }
});

test('a text that is too long only with a part that the rule cannot read is a note', (t) => {
  for (const text of ['{user[0]} left', '$t(shop.name) {', 'Terms &amp; rules', '%zz left now']) {
    assert.equal(judge(t, text, 'x', { max: 8 }), 'note', text);
    assert.equal(judge(t, text, 'x', { max: 20 }), undefined, text);
  }
});

test('a placeholder without a note is one error, however it is written', (t) => {
  for (const text of ['{count} left', '{ count } left', 'Hello {0}', '{{user.name}}', '${price}', '%s left', '%1$s of %2$s', '{a} of {b}', '{ $count } left', '{0:C}', '{price:.2f}', '%@ left', '%.2f EUR',
    '%ds left', '%{count} left', '%(count)s left', '{{- name}}', '{count | number}',
    '{count, plural, one {# loaf} other {# loaves}}']) {
    assert.equal(judge(t, text), 'error', text);
    assert.equal(judge(t, text, 'text', { note: ' ' }), 'error', text);
    assert.equal(judge(t, text, 'text', { note: 'How many are left, 0 to 40' }), undefined, text);
  }
  assert.match(problemsIn(t, { left: { text: '{count} of {total}' } })[0].message, /"left".*\{count\}, \{total\}.*note/);
});

test('a plural text names only its outer placeholders', (t) => {
  const text = '{count, plural, one {{bread}: {only}} other {# {things}}} for {name}';
  assert.match(problemsIn(t, { left: { text } })[0].message, /has \{count\}, \{name\} and no note/);
});

// ":hover" can be a word of the product.
test('a word after a colon is probably a placeholder, so without a note it is a note', (t) => {
  for (const text of ['Hi :name', ':count left']) {
    assert.equal(judge(t, text), 'note', text);
    assert.equal(judge(t, text, 'text', { note: 'x' }), undefined, text);
  }
  for (const text of ['Time: now', 'at 10:30', 'Thanks :)', 'See https://example.com', 'Party :tada:', 'std::string']) {
    assert.equal(judge(t, text), undefined, text);
  }
});

test('braces in code style, an empty pair and a percentage are no placeholders', (t) => {
  for (const text of ['Write `{count}` where the number goes', 'An object starts with {', 'Use {} for none', '20% discount', '100 %', 'Save 5 % so far', '50% off', '50%discount', '100 %sure',
    '5%-10%', '100%%']) {
    assert.equal(judge(t, text), undefined, text);
  }
});

test('a percent code in a web address is no placeholder, and a placeholder in one still is', (t) => {
  for (const text of ['See https://example.com/%d0%bf%d1%80', 'www.example.com/a%20b%dc']) {
    assert.equal(judge(t, text), undefined, text);
    assert.equal(judge(t, text, 'text', { max: text.length }), undefined, text);
    assert.equal(judge(t, text, 'text', { max: text.length - 1 }), 'error', text);
  }
  for (const text of ['https://example.com/%s', 'https://example.com/%d/edit', 'https://example.com/{id}', '%d0 left']) {
    assert.equal(judge(t, text), 'error', text);
  }
});

test('the marks of Markdown do not count as length, because nobody sees them', (t) => {
  for (const [text, max] of [['**Pay** now', 7], ['Pay *now*', 7], ['__Pay__ _now_', 7], ['Press `Pay`', 9], ['Read [the terms](https://example.com/terms)', 14],
    ['***Pay***', 3]]) {
    assert.equal(judge(t, text, 'x', { max }), undefined, text);
    assert.equal(judge(t, text, 'x', { max: max - 1 }), 'error', text);
  }
  for (const text of ['3 * 4 * 5', 'a_b_c', '* now', '5* hotel', '[x] Pay']) {
    assert.equal(judge(t, text, 'x', { max: text.length - 1 }), 'error', text);
  }
});

// ---- One key, one text

test('a key in two nodes of the same screen is an error at the second one', (t) => {
  const other = 'COPY-more-aaaa';
  const strings = { pay: { text: 'Pay' }, back: { text: 'Back' } };
  const [problem, ...rest] = feature(t, copyNode(strings), copyNode({ pay: { text: 'Pay now' } }, { id: other })).found();
  assert.deepEqual([problem.id, problem.severity, rest.length], [other, 'error', 0]);
  assert.match(problem.message, /"pay".*COPY-pay-aaaa.*SCR-pay-aaaa/);
});

test('the same key for two screens is fine, also when a node names no screen', (t) => {
  const strings = { title: { text: 'Pay' } };
  assert.deepEqual(feature(t, copyNode(strings), copyNode(strings, { id: 'COPY-b-aaaa', deps: ['SCR-other-aaaa'] }),
    copyNode(strings, { id: 'COPY-c-aaaa', deps: [] }), copyNode(strings, { id: 'COPY-d-aaaa', deps: [] })).found(), []);
});

test('a key twice in one list of texts is an error at its line, although JSON keeps only the last', (t) => {
  const text = `{ "schema": "ux/nodes@1", "nodes": [
    { "kind": "COPY", "title": "Texts", "deps": ["${SCREEN}"],
      "strings": {
        "pay": { "text": "Pay \\"now\\" {", "note": "pay: { is meant" },
        "back": { "text": "Back" },
        "p\\u0061y": { "text": "Pay" } },
      "id": "${COPY}" },
    { "id": "COPY-b-aaaa", "kind": "COPY", "title": "Texts", "deps": [], "strings": { "pay": { "text": "Pay" } } }
  ] }`;
  const f = feature(t, text);
  const [{ id, file, line, severity, message }, ...rest] = f.found();
  assert.deepEqual([id, file, line, severity, rest.length], [COPY, `${f.dir}/${FILE}`, 6, 'error', 0]);
  assert.match(message, /"pay" is there twice/);
});

test('a large file of texts takes time in proportion to its size', async (t) => {
  const { check } = require('../scripts/lib/lint/copy.cjs');
  const contextOf = (size) => {
    const strings = Object.fromEntries(Array.from({ length: size }, (_, i) => [`errorText${i}`, { text: `The {thing} number ${i} failed`, note: 'x' }]));
    const node = { id: COPY, kind: 'COPY', scope: 'feature', file: 'a.json', deps: [SCREEN], data: { strings } };
    const text = JSON.stringify(nodesFile({ id: COPY, strings }));
    return { slug: 'checkout', nodes: new Map([[COPY, node]]), readText: () => text };
  };
  const run = (size) => {
    const context = contextOf(size);
    return () => check(context);
  };
  await assertGrowsInProportion(t, '2000 texts', run, 2000, 400);
});

test('a node with two lists of texts is an error, because the first one is lost', (t) => {
  const f = feature(t, `{ "schema": "ux/nodes@1", "nodes": [{ "id": "${COPY}", "kind": "COPY", "title": "Texts", "deps": [],
    "strings": { "pay": { "text": "Pay" } },
    "strings": { "pay": { "text": "Pay" }, "strings": { "text": "Guitar strings" } } }] }`);
  const [{ id, line, severity, message }, ...rest] = f.found();
  assert.deepEqual([id, line, severity, rest.length], [COPY, 3, 'error', 0]);
  assert.match(message, /"strings" is there twice/);
});

// ---- Notes: what is probably weak

test('words that say nothing are a note', (t) => {
  for (const text of ['Click here', 'For the receipt, click  here.', 'Submit', 'SUBMIT!', 'Oops', 'Oops! The payment failed. Try again.', 'Whoops, no bread']) {
    assert.equal(judge(t, text), 'note', text);
  }
  for (const text of ['Submit your application', 'You can submit it until noon', 'Troops', 'Click the map']) {
    assert.equal(judge(t, text), undefined, text);
  }
});

test('an error text that does not say what to do is a note', (t) => {
  for (const key of ['error', 'errorText', 'pay.error.declined', 'load_failed', 'PAYMENT_ERROR']) {
    assert.equal(judge(t, 'The payment did not work', key), 'note', key);
    assert.equal(judge(t, 'The payment did not work. Try another card.', key), undefined, key);
  }
  for (const text of ['Enter the date as 31.12.2026', 'The email address needs an @', 'We check again when the connection is back']) {
    assert.equal(judge(t, text, 'error'), undefined, text);
  }
  for (const text of ['Your order failed', 'Invalid email address', 'The update did not work', 'The page cannot be opened']) {
    assert.equal(judge(t, text, 'error'), 'note', text);
  }
  assert.equal(judge(t, 'The terror of the deep', 'terrorTitle'), undefined);
});

test('the title, the text and the button of one error are judged together', (t) => {
  assert.deepEqual(problemsIn(t, {
    'error.declined.title': { text: 'Your bank declined the card' }, 'error.declined.text': { text: 'Nothing was charged.' },
    'error.declined.button': { text: 'Change the card' },
    'error.gone-one': { text: 'One loaf is left' }, 'error.gone-none': { text: 'Sold out' }, 'error.gone-retry': { text: 'To the bread' },
  }), []);
  const found = problemsIn(t, { errorLostTitle: { text: 'No answer' }, errorLostText: { text: 'The server is silent.' },
    errorTakenTitle: { text: 'Sold out' }, errorTakenRetry: { text: 'Choose again' } });
  assert.equal(found.length, 1);
  assert.match(found[0].message, /"errorLostTitle".*what to do/);
});

test('the first line of an error is one of its parts, whatever it is called', (t) => {
  for (const part of ['lead', 'headline']) {
    const lead = { [`error.${part}`]: { text: 'The plan could not be loaded.' }, 'error.body': { text: 'Nothing was changed.' } };
    assert.equal(problemsIn(t, lead).length, 1, 'nothing says what to do');
    assert.deepEqual(problemsIn(t, { ...lead, 'error.retry': { text: 'Load it' } }), [], part);
    // The button of another error is no way out of this one.
    assert.equal(problemsIn(t, { ...lead, 'error.save.retry': { text: 'Save it' } }).length, 1, part);
  }
});

test('one case of an error does not hide another, and a button of the case counts for all below it', (t) => {
  const keysOf = (strings) => problemsIn(t, strings).map(({ message }) => /^"([^"]+)"/.exec(message)[1]);
  assert.deepEqual(keysOf({ 'error.field.number': { text: 'The number is not complete' }, 'error.field.expiry': { text: 'Enter a later date' },
    'error.button': { text: 'Try again' } }), ['error.field.number']);
  assert.deepEqual(keysOf({ 'error.field.number': { text: 'The number is not complete' }, 'error.field.button': { text: 'Try again' } }), []);
});

test('in another language the English word lists stay silent, and the certain errors do not', (t) => {
  const german = { title: { text: 'Deine Bestellung ist noch nicht bezahlt' }, send: { text: 'Submit' },
    error: { text: 'Die Zahlung ist fehlgeschlagen' } };
  assert.deepEqual(problemsIn(t, german), []);
  assert.deepEqual(problemsIn(t, { title: { text: 'طلبك' }, error: { text: 'فشل الدفع' }, send: { text: 'Submit' } }), []);
  assert.deepEqual(problemsIn(t, { title: { text: 'Оплата заказа' }, error: { text: 'Банк отклонил карту' } }), []);
  assert.deepEqual(problemsIn(t, { error: { text: 'Le paiement a échoué' }, title: { text: 'Votre commande' } }), []);
  assert.deepEqual(severities(t, { ...german, left: { text: 'Noch {count} da' } }), ['error']);
  // A foreign name in an English interface changes nothing.
  assert.deepEqual(severities(t, { title: { text: 'Your table at the Café Müller' }, send: { text: 'Submit' } }), ['note']);
});

// ---- Which nodes

test('without a signed design nothing missing is asked for, and what is wrong stays an error', (t) => {
  const strings = { left: { text: '{count} left' }, hi: { text: 'Hi :name' }, error: { text: 'The payment failed' }, title: { text: 'Lorem ipsum' },
    send: { text: 'Submit' }, pay: { text: 'Pay now', max: 3 } };
  const keys = { greenfield: 6, feature: 6, redesign: 6, bugfix: 3, refactor: 3, emergency: 3, audit: 3 };
  for (const [changeType, count] of Object.entries(keys)) {
    const f = makeFeature({ changeType });
    t.after(f.cleanup);
    f.write(`${f.dir}/${FILE}`, nodesFile(copyNode(strings), copyNode({}, { id: 'COPY-none-aaaa' })));
    const found = lint(f.root, f.slug).filter(({ rule }) => rule === 'copy');
    assert.equal(found.filter(({ id }) => id === COPY).length, count, changeType);
    assert.equal(found.length - count, count === 6 ? 1 : 0, changeType);
  }
});

test('only the texts of the run are judged', (t) => {
  const f = feature(t, copyNode({ title: { text: 'Pay' } }));
  f.addNodes('components.json', [copyNode({ title: { text: '' } }, { id: 'COPY-shared-aaaa' })], 'project');
  assert.deepEqual(f.found(), []);
  assert.deepEqual(f.found('project').map(({ id }) => id), ['COPY-shared-aaaa']);
});
