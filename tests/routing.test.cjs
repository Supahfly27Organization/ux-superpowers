'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { routePrompt } = require('../scripts/lib/routing.cjs');
const { assertGrowsInProportion } = require('./helpers.cjs');
const prompts = require('./fixtures/prompts.json');

const ux = prompts.filter((p) => p.kind === 'ux');
const other = prompts.filter((p) => p.kind !== 'ux');
const show = (p) => {
  const got = routePrompt(p.text);
  return `  [${got.route}/${got.confidence}, expected ${p.route}] ${p.text}`;
};

test('fixtures have 25 UX, 20 backend and 15 near-miss prompts', () => {
  const count = (kind) => prompts.filter((p) => p.kind === kind).length;
  assert.deepEqual([count('ux'), count('backend'), count('near-miss')], [25, 20, 15]);
  assert.deepEqual([...new Set(ux.map((p) => p.route))].sort(), ['audit', 'feature', 'greenfield', 'redesign']);
  assert.ok(other.every((p) => p.route === 'none'));
});

test('no non-UX prompt gets a high-confidence route', () => {
  const bad = other.filter((p) => {
    const got = routePrompt(p.text);
    return got.route !== 'none' && got.confidence === 'high';
  });
  assert.equal(bad.length, 0, `false high-confidence routes:\n${bad.map(show).join('\n')}`);
});

// Only high-confidence routes are ever shown, so a low-confidence hit does not count.
test('at least 80% of UX prompts get the right high-confidence route', () => {
  const missed = ux.filter((p) => {
    const got = routePrompt(p.text);
    return got.route !== p.route || got.confidence !== 'high';
  });
  assert.ok(missed.length <= ux.length * 0.2, `${missed.length}/${ux.length} missed:\n${missed.map(show).join('\n')}`);
});

test('no UX prompt is confidently sent to the wrong workflow', () => {
  const wrong = ux.filter((p) => {
    const got = routePrompt(p.text);
    return got.confidence === 'high' && got.route !== p.route;
  });
  assert.equal(wrong.length, 0, `wrong workflow:\n${wrong.map(show).join('\n')}`);
});

test('commands and agent messages are not routed', () => {
  const ask = 'redesign the login page';
  assert.equal(routePrompt(ask).confidence, 'high');
  for (const text of [
    `/ux-superpowers:approve ${ask}`,
    `  /plan ${ask}`,
    `<task-notification>${ask}</task-notification>`,
    `<agent-message from="a">${ask}</agent-message>`,
    `note: <cross-session-message>${ask}`,
  ]) {
    assert.deepEqual(routePrompt(text), { route: 'none', confidence: 'low' }, text);
  }
});

test('empty, missing and very long input is handled quickly', async (t) => {
  for (const text of ['', '   ', undefined, null, 42]) {
    assert.deepEqual(routePrompt(text), { route: 'none', confidence: 'low' });
  }
  const route = (length) => {
    const prompt = 'add a new '.repeat(length / 10);
    return () => routePrompt(prompt);
  };
  await assertGrowsInProportion(t, 'a prompt of 2,000 characters', route(2_000), route(4_000), 5);
  // Only the start is routed, but all of it is searched for signs that no person wrote it.
  await assertGrowsInProportion(t, 'a prompt of 500,000 characters', route(500_000), route(1_000_000), 5);
  const late = `${'x '.repeat(2000)}redesign the login page`;
  assert.deepEqual(routePrompt(late), { route: 'none', confidence: 'low' }, 'text after 4,000 characters is ignored');
});

test('mentioning a page or form in passing is not a feature request', () => {
  for (const text of [
    'it looks like the page reloads twice after I submit',
    'we need to work out why the form sends the request twice',
    'i want to know which component renders the header',
  ]) {
    assert.notEqual(routePrompt(text).confidence, 'high', text);
  }
});

test('a typographic apostrophe reads like a plain one', () => {
  assert.deepEqual(routePrompt('I’d like a modal for renaming a project'), { route: 'feature', confidence: 'high' });
});

test('programming words that double as UI words stay quiet', () => {
  for (const text of [
    'add a response header for the http client',
    'implement the button webhook handler',
    'create a page parser for the e2e suite',
    'clean up the footer matching in the csv parsing code',
    'we want a form of backup for the sidebar config',
    'i need a form of proof that the contract was signed',
  ]) {
    assert.notEqual(routePrompt(text).confidence, 'high', text);
  }
});

// 30 UX prompts and 50 others by another author. The rules were then tuned on them, so this
// guards against regressions and says nothing about how often unseen requests are found.
test('regression on the tuning prompts: what was routed stays routed, the rest stays quiet', () => {
  const independent = require('./fixtures/prompts-independent.json')
    .map((p) => ({ text: p.text, route: p.expected }));
  const wanted = independent.filter((p) => p.route !== 'none');
  assert.deepEqual([wanted.length, independent.length - wanted.length], [30, 50]);

  const shown = (p) => routePrompt(p.text).confidence === 'high';
  const noise = independent.filter((p) => p.route === 'none' && shown(p));
  assert.equal(noise.length, 0, `false high-confidence routes:\n${noise.map(show).join('\n')}`);

  const missed = wanted.filter((p) => !shown(p) || routePrompt(p.text).route !== p.route);
  assert.ok(wanted.length - missed.length >= 27, `${missed.length}/30 missed:\n${missed.map(show).join('\n')}`);
});

test('a further 100 non-UX prompts stay quiet', () => {
  const quiet = require('./fixtures/prompts-quiet.json').map((p) => ({ text: p.text, route: p.expected }));
  assert.equal(quiet.length, 100);
  assert.ok(quiet.every((p) => p.route === 'none'));
  const noise = quiet.filter((p) => routePrompt(p.text).confidence === 'high');
  assert.equal(noise.length, 0, `false high-confidence routes:\n${noise.map(show).join('\n')}`);
});

test('sentences a review found routed by mistake stay quiet', () => {
  const bad = [
    'users should be able to authenticate with SAML',
    'allow users to upload files up to 2GB',
    'the page is dated March 3, update it',
    'write the release notes from scratch for the iOS build',
  ].filter((text) => routePrompt(text).confidence === 'high');
  assert.deepEqual(bad, []);
});
