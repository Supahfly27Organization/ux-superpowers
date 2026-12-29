'use strict';

// Reads declarations out of stylesheets and pages. Nothing is executed, and no import or link is followed.

/** No stylesheet nests deeper on purpose. */
const MAX_DEPTH = 50;

/** A comment, a text in quotes, an address without quotes, a part that a tool fills in, a brace or semicolon, or anything else. */
const PARTS = String.raw`"(?:[^"\\\n]|\\[^])*"?|'(?:[^'\\\n]|\\[^])*'?|url\(\s*(?!["'\s])[^)]*\)?|[#$]\{[^{}]*\}|[{};]`;
const CSS = new RegExp(String.raw`(\/\*[^]*?(?:\*\/|$))|${PARTS}|(?:(?!\/\*|url\(|[#$]\{)[^"'{};])+|[^]`, 'gi');
/** SCSS and Less also have comments up to the end of the line. */
const CSS_WITH_LINES = new RegExp(String.raw`(\/\*[^]*?(?:\*\/|$)|\/\/[^\n]*)|${PARTS}|(?:(?!\/[*\/]|url\(|[#$]\{)[^"'{};])+|[^]`, 'gi');

const DECLARATION = /^(--[^\s:]+|-?[a-z][\w-]*)\s*:([^]*)$/i;

const countLines = (text) => text.split('\n').length - 1;

/**
 * Every declaration as {name, value, line, inside}. `inside` lists what stands before the braces around it, from the outside in, such as
 * ["@media print", "a:hover"]. Runs of spaces and comments in a value become one space.
 */
function* declarationsIn(css, { lineComments = false, line: firstLine = 1 } = {}) {
  const inside = [];
  let depth = 0;
  let line = firstLine;
  let [parts, start] = [[], null];
  const take = () => {
    const text = parts.join('').replace(/\s+/g, ' ').trim();
    parts = [];
    return text;
  };
  const declaration = () => {
    const from = start;
    const [, name, value] = DECLARATION.exec(take()) ?? [];
    start = null;
    return value?.trim() ? [{ name, value: value.trim(), line: from, inside: inside.slice() }] : [];
  };
  for (const { 0: part, 1: comment } of css.matchAll(lineComments ? CSS_WITH_LINES : CSS)) {
    if (part === '{') {
      if (depth < MAX_DEPTH) inside.push(take());
      depth += 1;
      [parts, start] = [[], null];
    } else if (part === ';' || part === '}') {
      yield* declaration();
      if (part === '}' && depth > 0) {
        depth -= 1;
        if (depth < MAX_DEPTH) inside.pop();
      }
    } else if (comment) {
      parts.push(' ');
    } else {
      // The line of the first character that is no space.
      if (start === null && part.trim()) start = line + countLines(part.slice(0, part.search(/\S/)));
      parts.push(part);
    }
    line += countLines(part);
  }
  yield* declaration();
}

/** The page with its comments empty, so that the lines keep their numbers. */
const withoutComments = (html) => html.replace(/<!--[^]*?(?:-->|$)/g, (comment) => comment.replace(/[^\n]/g, ' '));

/** Every match with the number of its line. */
function* withLines(text, pattern) {
  let [line, from] = [1, 0];
  for (const match of text.matchAll(pattern)) {
    line += countLines(text.slice(from, match.index));
    from = match.index;
    yield { match, line };
  }
}

/** A function that says of places in a page, asked from the front to the back, whether they are inside of an <svg>. */
function pictureFinder(page) {
  const tags = [...page.matchAll(/<(\/?)svg\b/gi)];
  let [next, depth] = [0, 0];
  return (index) => {
    for (; next < tags.length && tags[next].index < index; next += 1) depth = Math.max(0, depth + (tags[next][1] ? -1 : 1));
    return depth > 0;
  };
}

/** The attributes with one of these names as {name, value, line, isInPicture}, also those in templates of a script. */
function* attributesIn(html, names) {
  const pattern = new RegExp(String.raw`\s(${names.join('|')})\s*=\s*(?:"([^"]*)"|'([^']*)')`, 'gi');
  const page = withoutComments(html);
  const isInPicture = pictureFinder(page);
  for (const { match: { 0: text, 1: name, 2: double, 3: single, index }, line } of withLines(page, pattern)) {
    yield { name: name.toLowerCase(), value: double ?? single, line: line + countLines(text.slice(0, text.search(/\S/))), isInPicture: isInPicture(index) };
  }
}

const inPicture = (declarations, isInPicture) => [...declarations].map((one) => ({ ...one, isInPicture }));

/** Every declaration in the style blocks and style attributes of a page or a component file. `isInPicture` is true for those of an <svg>. */
function* declarationsInPage(html, options) {
  const page = withoutComments(html);
  const isInPicture = pictureFinder(page);
  for (const { match: { 1: open, 2: css, index }, line } of withLines(page, /(<style\b[^<>]*>)([^]*?)(?:<\/style\s*>|$)/gi)) {
    yield* inPicture(declarationsIn(css, { ...options, line: line + countLines(open) }), isInPicture(index));
  }
  for (const { value, line, isInPicture: isSvg } of attributesIn(html, ['style'])) yield* inPicture(declarationsIn(value, { line }), isSvg);
}

/** The declarations of a file by its ending. An ending that holds no CSS gives none. */
function* declarationsOf(file, text) {
  const [ending] = /\.[a-z]+$/i.exec(file.toLowerCase()) ?? [];
  if (['.css', '.pcss', '.postcss'].includes(ending)) yield* declarationsIn(text);
  else if (['.scss', '.less'].includes(ending)) yield* declarationsIn(text, { lineComments: true });
  else if (['.html', '.htm', '.svg'].includes(ending)) yield* declarationsInPage(text);
  else if (['.vue', '.svelte', '.astro'].includes(ending)) yield* declarationsInPage(text, { lineComments: true });
}

/** Whether a declaration of a prototype is for the bar that switches its states, with the class `tool`. It is no part of the design. */
const isToolBar = ({ inside }) => inside.some((place) => !place.startsWith('@')
  && place.split(',').every((selector) => /^\s*\.tool(?![\w-])/.test(selector)));

module.exports = { attributesIn, declarationsIn, declarationsOf, isToolBar };
