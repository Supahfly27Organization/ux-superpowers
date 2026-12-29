'use strict';

const { cleanText } = require('../text.cjs');

/** The name of a text, as it is shown in a message. */
const quote = (key) => JSON.stringify(cleanText(key, 60));
const problem = (severity, { id, file }, message, line = null) => ({ id, file, line, message, severity });

// ---- One text

/** Text that only holds a place. Words that a screen can really show, such as "Title" or "Ipsum", are not here. */
const FILLER = /\blorem\s+ipsum\b|\bdolor\s+sit\s+amet\b|^\W*(?:(?:TBD|FIXME)(?::.*)?|xxx+|asdf\w*|(?:insert )?text (?:goes )?here)\W*$/;
const isFiller = (text) => FILLER.test(text) || FILLER.test(text.toLowerCase());

/** A placeholder: `{count}`, `{{count}}`, `{count, plural, ...}`, `%s` or `%1$s`. */
const PLACEHOLDER = /\{\s*([\p{L}\d_][\w.$-]*)\s*[,}]|%(?:\d+\$)?[sd]\b/gu;
/** A screen can explain a placeholder to people who program: then it stands in code style. */
const withoutCode = (text) => text.replace(/`[^`]*`/g, '');
const placeholdersIn = (text) =>
  [...new Set([...withoutCode(text).matchAll(PLACEHOLDER)].map(([all, name]) => (name ? `{${name}}` : all)))];

const segmenter = new Intl.Segmenter();
/** The characters that a person counts: an emoji of several parts is one. */
const lengthOf = (text) => [...segmenter.segment(text)].length;

/** The text without its placeholders. Their values are not known here, so only the rest is sure to be shown. */
function fixedPart(text) {
  let rest = text.replace(/%(?:\d+\$)?[sd]\b/g, '');
  for (let before = ''; before !== rest;) {
    before = rest;
    rest = rest.replace(/\{[^{}]*\}/g, '');
  }
  return rest;
}

/** What is certainly wrong with a text. */
function errorsOf(key, { text, note, max }) {
  if (!cleanText(text)) return [`${quote(key)} is empty: write the text, or remove the key`];
  const found = [];
  if (isFiller(cleanText(text, Infinity))) found.push(`${quote(key)} is only filler: write what the person will read`);
  const placeholders = placeholdersIn(text);
  if (max < 1) {
    found.push(`${quote(key)} has a max of ${max}: give the number of characters that fit, or remove max`);
  } else if (max !== undefined) {
    const length = lengthOf(placeholders.length ? fixedPart(text) : text);
    const without = placeholders.length ? ' without its placeholders' : '';
    if (length > max) found.push(`${quote(key)} has ${length} characters${without}, but only ${max} fit: shorten it, or give it more room`);
  }
  if (placeholders.length && !cleanText(note)) {
    found.push(`${quote(key)} has ${placeholders.join(', ')} and no note: say in "note" what it stands for, with an example`);
  }
  return found;
}

// ---- Weak words. These lists are English, and a match is only probably a mistake.

/** Words that only one side has. "die", "was" or "van" would be in both. */
const ENGLISH = new Set('the your you and with this that are from can cannot our what'.split(' '));
const FOREIGN = new Set(('der das und nicht ist ein eine bitte wir le les des votre pas une el los las para una por il di che '
  + 'het een niet och inte og ikke nie bir ve').split(' '));

/** A guess, because no field says it: more words that only English has than words that it does not have. */
function areEnglish(texts) {
  const words = texts.flatMap((text) => text.toLowerCase().match(/\p{L}+/gu) ?? []);
  const count = (isOne) => words.filter(isOne).length;
  return count((word) => ENGLISH.has(word)) >= count((word) => FOREIGN.has(word) || /[^a-z]/.test(word));
}

const WEAK = [
  [/\bclick\s+here\b/i, 'says "click here": name what opens, because a screen reader lists links without the text around them'],
  [/^\W*submit\W*$/i, 'says only "Submit": name what happens, such as "Send the order"'],
  [/\b(?:oops|whoops)\b/i, 'says "oops": say what happened'],
  [/^TODO(?::|$)/, 'looks unfinished: write the text'],
];

/** Something that a person can do, or that goes on without them. Left out is what is as often a thing: "Your order failed". */
const NEXT_STEP = new RegExp(`\\b(?:${['again', 'please', 'must', 'needs?', 'you can', 'try', 'retry', 'check', 'enter', 'choose', 'select', 'pick',
  'use', 'add', 'remove', 'correct', 'go', 'look', 'see', 'write', 'call us', 'email us', 'contact', 'ask', 'wait', 'reload', 'refresh', 'connect',
  'sign in', 'log in', 'turn on', 'allow'].join('|')})\\b`, 'i');
const ERROR_WORDS = ['error', 'errors', 'failed', 'failure'];
/** The last word of a key that names a part of one message, as in "errorDeclinedTitle". Any button is a next step. */
const BUTTONS = ['button', 'action', 'link', 'retry'];
const PARTS = [...BUTTONS, 'title', 'heading', 'text', 'body', 'message', 'hint', 'detail', 'label'];

const wordsOf = (key) => key.replace(/(\p{Ll}|\d)(?=\p{Lu})/gu, '$1 ').toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean);

/** What the texts of one error have in common: the words of the key up to "error" and the case after it. Null for other texts. */
function errorOf(words) {
  const at = words.findIndex((word) => ERROR_WORDS.includes(word));
  if (at < 0) return null;
  return words.slice(0, words.length > at + 1 && !PARTS.includes(words[at + 1]) ? at + 2 : at + 1).join(' ');
}

/** The errors that name no next step, each by its first key. The title, the text and the button of an error count together. */
function errorsWithoutStep(strings) {
  const errors = new Map();
  for (const [key, { text }] of strings) {
    const words = wordsOf(key);
    const name = errorOf(words);
    if (name === null) continue;
    if (!errors.has(name)) errors.set(name, { key, hasStep: false });
    if (BUTTONS.includes(words.at(-1)) || NEXT_STEP.test(text)) errors.get(name).hasStep = true;
  }
  return [...errors.values()].filter(({ hasStep }) => !hasStep).map(({ key }) => key);
}

function notesOf(strings) {
  const weak = strings.flatMap(([key, { text }]) => WEAK.filter(([pattern]) => pattern.test(cleanText(text, Infinity)))
    .map(([, message]) => `${quote(key)} ${message}`));
  return [...weak, ...errorsWithoutStep(strings).map((key) =>
    `${quote(key)} may not say what to do now: add it, unless a button beside it does`)];
}

// ---- One key, one text

/** The keys that several nodes give to the same screen, reported at the later node. */
function sharedKeys(copies) {
  const first = new Map();
  return copies.flatMap((node) => {
    const taken = new Map();
    for (const screen of node.deps.filter((id) => id.startsWith('SCR-'))) {
      for (const key of Object.keys(node.data.strings)) {
        const place = `${screen} ${key}`;
        if (!first.has(place)) first.set(place, node.id);
        else if (first.get(place) !== node.id) taken.set(key, [first.get(place), screen]);
      }
    }
    return [...taken].map(([key, [id, screen]]) =>
      problem('error', node, `${quote(key)} is in ${id} too, for the same screen ${screen}: keep one of them`));
  });
}

/**
 * The keys that one `strings` has twice, as {id, key, line}. JSON.parse keeps the last one and says nothing, so this
 * looks at the text of the file, which is known to be valid JSON.
 */
function repeatedKeys(text) {
  const found = [];
  const open = [];
  let key = null;
  for (const { 0: token, 1: string, 2: colon, index } of text.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|[{}[\]]/g)) {
    const inside = open.at(-1);
    if (colon) {
      key = JSON.parse(string);
      if (inside.name === 'strings' && inside.keys.has(key)) found.push({ node: open.at(-2), key, index });
      inside.keys.add(key);
    } else if (string) {
      if (key === 'id') inside.id = JSON.parse(string);
    } else if ('{['.includes(token)) {
      open.push({ name: key, keys: new Set() });
      key = null;
    } else {
      open.pop();
    }
  }
  return found.map(({ node, key: name, index }) => ({ id: node.id, key: name, line: text.slice(0, index).split('\n').length }));
}

function check({ slug, nodes, readText }) {
  const scope = slug === 'project' ? 'project' : 'feature';
  const copies = [...nodes.values()].filter((node) => node.kind === 'COPY' && node.scope === scope);
  const isEnglish = areEnglish(copies.flatMap(({ data }) => Object.values(data.strings).map(({ text }) => text)));
  const repeated = [...new Set(copies.map(({ file }) => file))].flatMap((file) => repeatedKeys(readText(file) ?? '')
    .filter(({ id }) => nodes.get(id)?.file === file)
    .map(({ id, key, line }) => problem('error', { id, file }, `${quote(key)} is there twice, and only the last one counts: keep one`, line)));
  return [
    ...copies.flatMap((node) => {
      const strings = Object.entries(node.data.strings);
      if (!strings.length) return [problem('error', node, 'has no texts: write them, or remove the node')];
      const written = strings.filter(([, { text }]) => cleanText(text));
      return [
        ...strings.flatMap(([key, string]) => errorsOf(key, string)).map((message) => problem('error', node, message)),
        ...(isEnglish ? notesOf(written) : []).map((message) => problem('note', node, message)),
      ];
    }),
    ...sharedKeys(copies),
    ...repeated,
  ];
}

module.exports = { rule: 'copy', check };
