'use strict';

const { REPAIRS } = require('../gates.cjs');
const { cleanText } = require('../text.cjs');

/** The types of work in which nobody signs a design. They get told what is wrong, and not what is missing. */
const WITHOUT_DESIGN = [...REPAIRS, 'emergency', 'audit'];

/** The name of a text, as it is shown in a message. */
const quote = (key) => JSON.stringify(cleanText(key, 60));
const problem = (severity, { id, file }, message, line = null) => ({ id, file, line, message, severity });

// ---- One text

const FILLER = /\blorem\s+ipsum\b|\bdolor\s+sit\s+amet\b/i;

/** A placeholder in braces, up to the end of its name: `{count}`, `{{- user.name}}`, `{ $count }`, `{price:.2f}`, `{count, plural, ...}`. */
const NAME = /^\{+\s*-?\s*\$?([\p{L}\d_][\p{L}\d_.$-]*)\s*(?:[,}|]|:(?=\S))/u;
/** The other forms. "50%discount" and "at 10:30" have none of them. */
const FORMS = [
  { form: /(?<!\d\s?)%(?:\d+\$)?(?:\(\w+\))?0?\d?(?:\.\d+)?[@sdiuf]/g, severity: 'error' }, // %s, %1$s, %@, %.2f, %(name)s
  { form: /(?<![^\s(]):[a-z]\w*\b(?!:)/gi, severity: 'note' }, // :name. It can be a word of the product, such as ":hover".
];
/** "%d0" in a web address is one character of it. "%d" there is a placeholder like anywhere else. */
const ADDRESS = /\b(?:https?:\/\/|www\.)\S+/gi;
const PERCENT_CODE = /%[\da-f]{2}/gi;
const TAG = /<\/?[a-z\d][^<>]*>/gi;
/** What can stand for something else on the screen, once all that is known has been taken out. */
const UNREAD = /[{}]|%[a-z@(]|&#?\w+;/i;
/** A screen can explain a placeholder to people who program: then it stands in code style. */
const withoutCode = (text) => text.replace(/`[^`]*`/g, '');

/** The text without the marks of Markdown, which nobody sees. A sign that stands alone, as in "3 * 4", is none. */
const withoutMarks = (text) => text
  .replace(/(?<!!)\[([^\[\]]+)\]\([^()\s]+\)/g, '$1')
  .replace(/(?<![\p{L}\p{N}*])(\*{1,3})(?=[^\s*])([^*]*[^\s*])\1(?![\p{L}\p{N}*])/gu, '$2')
  .replace(/(?<![\p{L}\p{N}_])(_{1,3})(?=[^\s_])([^_]*[^\s_])\1(?![\p{L}\p{N}_])/gu, '$2')
  .replace(/`([^`]+)`/g, '$1');

/** The text cut into its outermost pairs of braces and the rest. A plural text has more braces inside. */
function splitBraces(text) {
  const [pairs, between] = [[], []];
  let [depth, from] = [0, 0];
  for (const { 0: brace, index } of text.matchAll(/[{}]/g)) {
    if (brace === '{') {
      if (depth === 0) {
        between.push(text.slice(from, index));
        from = index;
      }
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
      if (depth > 0) continue;
      pairs.push(text.slice(from, index + 1));
      from = index + 1;
    }
  }
  return { pairs, between: [...between, text.slice(from)] };
}

/** The placeholders of a text as [{name, severity}], and the rest, which is sure to be shown unless UNREAD is in it. */
function read(text) {
  const { pairs, between } = splitBraces(text);
  const names = pairs.map((pair) => NAME.exec(pair)?.[1]);
  const found = names.filter(Boolean).map((name) => ({ name: `{${name}}`, severity: 'error' }));
  // `${count}`, `%{count}` and `#{count}` have a sign before the brace.
  let rest = between.map((part, i) => (names[i] ? part.replace(/[$%#]$/, '') : part + (pairs[i] ?? ''))).join('');
  // A code is replaced by as many letters as it has signs, because the person sees all of them.
  rest = rest.replace(ADDRESS, (address) => address.replace(PERCENT_CODE, 'xxx'));
  for (const { form, severity } of FORMS) {
    rest = rest.replace(form, (name) => {
      found.push({ name, severity });
      return '';
    });
  }
  return { found, rest: rest.replace(TAG, '') };
}

const segmenter = new Intl.Segmenter();
/** The characters that a person counts: an emoji of several parts is one, and a soft hyphen or a mark for the direction is none. */
const lengthOf = (text) => [...segmenter.segment(text)]
  .filter(({ segment }) => !/^[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]+$/u.test(segment)).length;

function explainLength(key, text, max) {
  if (max === undefined) return [];
  if (max < 1) return [['error', `${quote(key)} has a max of ${max}: give the number of characters that fit, or remove max`]];
  const shown = withoutMarks(text);
  const { rest } = read(shown);
  const length = lengthOf(rest);
  if (length <= max) return [];
  if (UNREAD.test(rest)) return [['note', `${quote(key)} may be too long, with parts that this rule cannot read: see if ${max} characters are enough`]];
  const without = rest.length === text.length ? '' : ' without placeholders, tags and marks';
  return [['error', `${quote(key)} has ${length} characters${without}, but only ${max} fit: shorten it, or give it more room`]];
}

/** What is wrong with one text, as [severity, message]. */
function problemsOf([key, { text, note, max }], asksForMissing) {
  if (!cleanText(text)) return [['error', `${quote(key)} is empty: write the text, or remove the key`]];
  const problems = explainLength(key, text, max);
  if (FILLER.test(text)) problems.push(['error', `${quote(key)} is only filler: write what the person will read`]);
  const { found } = read(withoutCode(text));
  if (asksForMissing && found.length && !cleanText(note)) {
    const names = [...new Set(found.map(({ name }) => name))].join(', ');
    const severity = found.some((one) => one.severity === 'error') ? 'error' : 'note';
    problems.push([severity, `${quote(key)} has ${names} and no note: say in "note" what it stands for, with an example`]);
  }
  return problems;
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
  [/^(?:TODO|TBD|FIXME)(?::|$)|^(?:XXX+|xxx+|asdf)$/, 'looks unfinished: write the text'],
  [/^\W*(?:insert )?text (?:goes )?here\W*$/i, 'looks unfinished: write the text'],
];

/** Something that a person can do, or that goes on without them. Left out is what is as often a thing: "Your order failed". */
const NEXT_STEP = new RegExp(`\\b(?:${['again', 'please', 'must', 'needs?', 'you can', 'try', 'retry', 'check', 'enter', 'choose', 'select', 'pick',
  'use', 'add', 'remove', 'correct', 'go', 'look', 'see', 'write', 'call us', 'email us', 'contact', 'ask', 'wait', 'reload', 'refresh', 'connect',
  'sign in', 'log in', 'turn on', 'allow'].join('|')})\\b`, 'i');
const ERROR_WORDS = ['error', 'errors', 'failed', 'failure'];
/** The last word of a key that names a part of one message, as in "errorDeclinedTitle". Any button is a next step. */
const BUTTONS = ['button', 'action', 'link', 'retry'];
const PARTS = [...BUTTONS, 'title', 'heading', 'headline', 'lead', 'text', 'body', 'message', 'hint', 'help', 'detail', 'label'];

const wordsOf = (key) => key.replace(/(\p{Ll}|\d)(?=\p{Lu})/gu, '$1 ').toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean);

/**
 * The errors that name no next step, each by its first key. The title, the text and the button of an error count together, and
 * those of "error.field" also count for "error.field.number". Those of "error" alone do not count for every error.
 */
function errorsWithoutStep(strings) {
  const errors = new Map();
  const withStep = new Set();
  for (const [key, { text }] of strings) {
    const words = wordsOf(key);
    const hasStep = BUTTONS.includes(words.at(-1)) || NEXT_STEP.test(text);
    const start = words.findIndex((word) => ERROR_WORDS.includes(word)) + 1;
    if (!start) continue;
    while (words.length > start && PARTS.includes(words.at(-1))) words.pop();
    const name = words.join(' ');
    if (hasStep) withStep.add(name);
    if (!errors.has(name)) errors.set(name, { key, above: words.slice(start + 1).map((_, i) => words.slice(0, start + 1 + i).join(' ')) });
  }
  return [...errors].filter(([name, { above }]) => ![name, ...above].some((one) => withStep.has(one))).map(([, { key }]) => key);
}

function notesOf(strings, asksForMissing) {
  const weak = strings.flatMap(([key, { text }]) => WEAK.filter(([pattern]) => pattern.test(cleanText(text, Infinity)))
    .map(([, message]) => `${quote(key)} ${message}`));
  return [...weak, ...(asksForMissing ? errorsWithoutStep(strings) : []).map((key) =>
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
 * The keys that one `strings` has twice, and "strings" where a node has two, as {id, key, line}. JSON.parse keeps the last one and says nothing, so this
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
      const isText = inside.name === 'strings';
      if ((isText || key === 'strings') && inside.keys.has(key)) found.push({ node: isText ? open.at(-2) : inside, key, index });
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

function check({ slug, changeType, nodes, readText }) {
  const scope = slug === 'project' ? 'project' : 'feature';
  const asksForMissing = !WITHOUT_DESIGN.includes(changeType);
  const copies = [...nodes.values()].filter((node) => node.kind === 'COPY' && node.scope === scope);
  const isEnglish = areEnglish(copies.flatMap(({ data }) => Object.values(data.strings).map(({ text }) => text)));
  const repeated = [...new Set(copies.map(({ file }) => file))].flatMap((file) => repeatedKeys(readText(file) ?? '')
    .filter(({ id }) => nodes.get(id)?.file === file)
    .map(({ id, key, line }) => problem('error', { id, file }, `${quote(key)} is there twice, and only the last one counts: keep one`, line)));
  return [
    ...copies.flatMap((node) => {
      const strings = Object.entries(node.data.strings);
      if (!strings.length) return asksForMissing ? [problem('error', node, 'has no texts: write them, or remove the node')] : [];
      const written = strings.filter(([, { text }]) => cleanText(text));
      return [
        ...strings.flatMap((entry) => problemsOf(entry, asksForMissing)).map(([severity, message]) => problem(severity, node, message)),
        ...(isEnglish ? notesOf(written, asksForMissing) : []).map((message) => problem('note', node, message)),
      ];
    }),
    ...sharedKeys(copies),
    ...repeated,
  ];
}

module.exports = { rule: 'copy', check };
