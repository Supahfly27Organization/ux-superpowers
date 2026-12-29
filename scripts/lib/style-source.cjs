'use strict';

const path = require('node:path');
const { colorsIn } = require('./raw-colors.cjs');

// Finds the places in a file that set how something looks. It knows no language completely: what it does not understand, it
// leaves out. So a color can be missed, but a word in a text or an address never counts as one.

const STYLE_FILES = ['.css', '.pcss', '.postcss', '.scss', '.less'];
const MARKUP_FILES = ['.html', '.htm', '.vue', '.svelte', '.astro'];
const CODE_FILES = ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts'];
/** How deep code in templates in code is followed. */
const MAX_DEPTH = 8;
/** How far back the name is looked for that a value belongs to. */
const LOOK_BACK = 300;

/** Properties whose value can hold a color. In others a word such as "tan" or "gold" is a name. */
const COLOR_PROPERTY = new RegExp(`^(?:-webkit-|-moz-)?(?:${[
  'color', 'bgcolor', 'background(?:-color|-image)?',
  'border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?',
  'outline(?:-color)?', 'fill', 'stroke', '(?:box-|text-)?shadow', 'filter', 'backdrop-filter', 'column-rule(?:-color)?',
  'text-decoration(?:-color)?', '(?:caret|accent|flood|stop|lighting|scrollbar|shadow|tap-highlight|text-fill|text-stroke|text-emphasis)-color',
].join('|')})$`);
/** The color of a mask only says how much shows through. */
const IS_MASK = /^(?:-webkit-)?mask\b/;
/** Attributes and fields that hold an address, a name or something that a person chose. */
const NO_STYLE = /^(?:href|xlink:href|to|id|for|html-for|hash|url|path|key|target|selector|content|value|default-value|placeholder|aria-[\w-]+)$/;
const SVG_TAG = /^(?:svg|g|path|circle|ellipse|rect|line|polygon|polyline|text|tspan|use|stop|linearGradient|radialGradient)$/i;
const LOGO = /logo|wordmark/i;

const TAILWIND_COLOR = /^(?:bg|text|border(?:-[xytrblse])?|fill|stroke|ring(?:-offset)?|shadow|inset-shadow|drop-shadow|from|via|to|outline|decoration|accent|caret|divide|placeholder)$/;
const TAILWIND_SPACE = /^(?:[mp][xytrblse]?|gap(?:-[xy])?|space-[xy])$/;

const blank = (text) => text.replace(/[^\n]/g, ' ');
/** The CSS name of a field such as `backgroundColor`, `style.color` or `style:color`. */
const cssName = (key) => key.split(/[.:]/).at(-1).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

// ---- CSS

/** What says nothing about the look: comments, texts and addresses. Interpolations become "$", which no value has as a number. */
const CSS_SKIPPED = /\/\*[^]*?(?:\*\/|$)|(?<=^|[\s;{}])\/\/[^\n]*|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|(?<![\w-])url\([^()"']*(?:"[^"\n]*"|'[^'\n]*')?[^()"']*\)|[#@]\{[^{}]*\}/gi;
const maskCss = (css) => css.replace(CSS_SKIPPED, (text) => (/^[#@]\{/.test(text) ? '$'.repeat(text.length) : blank(text)));

/** A selector for the whole page or for a theme, where the values of tokens stand. */
const ROOT_PART = /^(?:&|:root|html|body|:host(?:\([^()]*\))?|\.(?:dark|light)|\.theme[\w-]*|\[[\w-]*(?:theme|mode|scheme)[^\]]*\]|:(?:where|is|not)\([^()]*\)|\s+)+$/;
const isRoot = (selector) => selector.split(',').every((part) => ROOT_PART.test(part.trim()));

/** The block that a line such as "@media print" or ".button" opens inside another block. */
function openBlock(prelude, above) {
  const text = prelude.trim();
  if (!text.startsWith('@')) return { ...above, isTop: false, isRoot: isRoot(text) };
  return {
    ...above,
    isTop: false,
    isRoot: above.isRoot || /^@(?:theme|property)\b/.test(text),
    isPrint: above.isPrint || /^@media\b.*\bprint\b/s.test(text),
  };
}

/** Adds the declaration in `css` between two places. */
function addDeclaration(add, css, at, [from, to], block) {
  const text = css.slice(from, to);
  const start = from + text.length - text.trimStart().length;
  const statement = /^@([\w-]+)(?!\s*:)\b/.exec(text.trimStart());
  const colon = text.indexOf(':');
  if (statement) {
    const [, name] = statement;
    if (name === 'value') add({ at: at + start, name: null, value: text.trimStart(), place: 'variable' });
    else if (name === 'apply') addClasses(add, text, at + from);
    else if (name === 'include') add({ at: at + start, name: null, value: text.trimStart(), place: 'unsure' });
    return;
  }
  const name = colon < 0 ? null : /([\w$@-]+)\s*$/.exec(text.slice(0, colon))?.[1].toLowerCase();
  if (!name) return;
  const isVariable = /^(?:\$|@|--)/.test(name);
  let place = block.isPrint ? 'unsure' : 'style';
  if (block.isRoot && (name.startsWith('--') || name === 'initial-value')) place = 'definition';
  else if (isVariable) place = block.isTop ? 'variable' : 'unsure';
  add({ at: at + from + colon + 1, name, value: text.slice(colon + 1), place, names: COLOR_PROPERTY.test(name) });
}

/** Adds every declaration of a style sheet, of nested rules too, or of a `style` attribute. `at` is where the text starts. */
function readCss(add, source, at = 0) {
  const css = maskCss(source);
  const blocks = [{ isTop: true, isRoot: false, isPrint: false }];
  let [start, depth] = [0, 0];
  for (const { 0: sign, index } of css.matchAll(/[{}();]/g)) {
    if (sign === '(') depth += 1;
    else if (sign === ')') depth = Math.max(0, depth - 1);
    else if (sign !== ';' || !depth) {
      if (sign === '{') blocks.push(openBlock(css.slice(start, index), blocks.at(-1)));
      else addDeclaration(add, css, at, [start, index], blocks.at(-1));
      if (sign === '}' && blocks.length > 1) blocks.pop();
      [start, depth] = [index + 1, 0];
    }
  }
  addDeclaration(add, css, at, [start, css.length], blocks.at(-1));
}

/** Adds the values that Tailwind classes hold in brackets, such as `bg-[#123456]`. Names such as `bg-red-600` come from its theme. */
function addClasses(add, text, at) {
  for (const { 1: before, 2: utility, 3: value, index } of text.matchAll(/(^|[\s:!"'`])-?([a-z][a-z-]{0,20})-\[([^\]\s]{1,200})\]/g)) {
    let name = null;
    if (TAILWIND_COLOR.test(utility)) name = 'color';
    else if (TAILWIND_SPACE.test(utility)) name = 'padding';
    if (name && !/^url\(/.test(value)) {
      add({ at: at + index + before.length, name, value: value.replace(/^color:/, '').replaceAll('_', ' '), place: 'style', names: false });
    }
  }
  for (const { 1: name, 2: value, index } of text.matchAll(/(?<=^|[\s:!])\[([a-z-]{1,40}):([^\]\s]{1,200})\]/g)) {
    add({ at: at + index, name, value: value.replaceAll('_', ' '), place: name.startsWith('--') ? 'unsure' : 'style', names: false });
  }
}

// ---- Code and markup

const LITERAL = /\/\*[^]*?(?:\*\/|$)|<!--[^]*?(?:-->|$)|(?<=^|[\s;{}(),>])\/\/[^\n]*|(?<!\w)(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(?<==)"[^"]*"|`/g;
const QUOTED = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/y;

/** The template that starts at `start`: its end, and the places of the code in it. Null when it has no end. */
function readTemplate(code, start) {
  const open = ['`'];
  const holes = [];
  for (let i = start + 1; i < code.length; i += 1) {
    const sign = code[i];
    if (open.at(-1) === '`') {
      if (sign === '\\') i += 1;
      else if (sign === '`') open.pop();
      else if (sign === '$' && code[i + 1] === '{') {
        if (open.length === 1) holes.push([i, null]);
        open.push('{');
        i += 1;
      }
    } else if (sign === '`' || sign === '{') open.push(sign);
    else if (sign === '}') {
      open.pop();
      if (open.length === 1) holes.at(-1)[1] = i + 1;
    } else if (sign === '"' || sign === "'") {
      QUOTED.lastIndex = i;
      if (QUOTED.test(code)) i = QUOTED.lastIndex - 1;
    }
    if (!open.length) return { end: i + 1, holes };
  }
  return null;
}

/** The code with comments blank and all texts filled with "_", and the list of these texts. */
function readLiterals(code) {
  const literals = [];
  const parts = [];
  let done = 0;
  let hasTemplates = true;
  LITERAL.lastIndex = 0;
  for (let match = LITERAL.exec(code); match; match = LITERAL.exec(code)) {
    const start = match.index;
    let [text] = match;
    let holes = [];
    if (text === '`') {
      const template = hasTemplates ? readTemplate(code, start) : null;
      hasTemplates = template !== null;
      if (!template) continue;
      holes = template.holes;
      text = code.slice(start, template.end);
    }
    const isText = /^["'`]/.test(text);
    if (isText) literals.push({ start, end: start + text.length, isTemplate: text[0] === '`', holes });
    parts.push(code.slice(done, start), isText ? `${text[0]}${'_'.repeat(text.length - 2)}${text[0]}` : blank(text));
    done = start + text.length;
    LITERAL.lastIndex = done;
  }
  return { masked: parts.join('') + code.slice(done), literals };
}

/** The drawings in the code, as {start, end, isLogo}. A logo has colors of its own. */
function findDrawings(code, masked) {
  const drawings = [];
  let depth = 0;
  for (const { 0: tag, index } of masked.matchAll(/<svg\b|<\/svg\s*>/gi)) {
    if (tag[1] !== '/') {
      const nearby = code.slice(Math.max(0, index - LOOK_BACK), index + LOOK_BACK);
      if (!depth) drawings.push({ start: index, end: code.length, isLogo: LOGO.test(nearby) });
      depth += 1;
    } else if (depth) {
      depth -= 1;
      if (!depth) drawings.at(-1).end = index;
    }
  }
  return drawings;
}

/** The end of the code before a bracket in which every field is a style. */
const STYLE_OPENER = new RegExp(`(?:${[
  '(?:^|[\\s:])(?:styles?|sx|css|[a-z]+Styles?)\\s*=', '\\bCSSProperties\\b[^=;{}]*=',
  '\\b(?:css|keyframes|globalStyle|StyleSheet\\.create|makeStyles)\\s*\\(', '\\bstyled(?:\\.\\w+|\\([^()]*\\))\\s*\\(',
].join('|')})\\s*$`);
/** The end of the code before a template that holds CSS. */
const CSS_TAG = /(?:\b(?:css|keyframes|createGlobalStyle|injectGlobal)|\bstyled(?:\.\w+|\([^()]*\))(?:\.\w+\([^()]*\))*(?:<[^`]*>)?|<style[^<>]*>\s*\{)\s*$/;

/** The name that a text belongs to: an attribute, a field or what it is assigned to. `before` is the code up to the text. */
function findKey(before, masked, opener) {
  const direct = /([\w.:@$-]+)\s*=\s*$/.exec(masked);
  if (direct) return { key: direct[1].replace(/^:/, ''), isAttribute: true };
  const field = /^\s*(["']?)([\w-]+)\1\s*:/.exec(before);
  if (field) return { key: field[2], isAttribute: false };
  const assigned = /([\w.:@$-]+)\s*=(?![=>])[^=]*$/.exec(masked);
  if (assigned) return { key: assigned[1], isAttribute: false };
  return { key: opener ?? '', isAttribute: Boolean(opener) };
}

/** The name of the element whose attribute is at the end of this code. */
function tagBefore(masked) {
  const [, tag] = /<([A-Za-z][\w.-]*)(?![^]*<[A-Za-z])/.exec(masked) ?? [];
  return tag ?? '';
}

/** The whole text as one color, where the name does not say that it is a style. A number or an address can look the same. */
function isLikelyColor(text, name) {
  const trimmed = text.trim();
  const [color] = colorsIn(trimmed);
  if (color?.text !== trimmed || NO_STYLE.test(name)) return false;
  if (!trimmed.startsWith('#') || /colou?r|fill|stroke|background|tint|shade/.test(name)) return true;
  return trimmed.length > 5 && !/^#(?:\d+|facade|decade|deface|efface|accede|beaded)$/i.test(trimmed);
}

/** Adds what a text in the code sets. */
function addText(add, content, { at, key, isAttribute, isStyle, drawing, tag, depth }) {
  if (drawing?.isLogo) return;
  const name = cssName(key);
  const isCanvas = /^(?:fill|stroke)-style$/.test(name);
  const place = drawing ? 'unsure' : 'style';
  const addInDrawing = (one) => add(drawing && one.place === 'style' ? { ...one, place } : one);
  addClasses(addInDrawing, content, at);
  if (name === 'style' || name === 'css-text') {
    if (/^\s*[{[]/.test(content)) readCode(addInDrawing, content, { at, isStyle: true, depth: depth + 1 });
    else readCss(addInDrawing, content, at);
  } else if (isStyle || /(?:^|[.:])style[.:][\w-]+$/.test(key) || isCanvas) {
    // A custom property can be a value that the style sheet of the component uses, as in CSS.
    const isProperty = name && !name.startsWith('--');
    add({ at, name: name || null, value: content, place: isProperty ? place : 'unsure', names: isCanvas || COLOR_PROPERTY.test(name) });
  } else if (name.includes('-') && COLOR_PROPERTY.test(name)) {
    add({ at, name, value: content, place, names: false });
  } else if (isAttribute && /^(?:fill|stroke)$/.test(name)) {
    add({ at, name, value: content, place: SVG_TAG.test(tag) ? 'unsure' : place, names: false });
  } else if (isLikelyColor(content, name)) {
    add({ at, name, value: content, place: 'unsure', names: false });
  }
}

/** Adds what the texts of a template set: a style sheet, markup or a plain text. */
function addTemplate(add, code, { start, end, holes }, { before, at, depth, ...context }) {
  let content = code.slice(start + 1, end - 1);
  for (const [from, to] of holes) {
    content = content.slice(0, from - start - 1) + '$'.repeat(to - from) + content.slice(to - start - 1);
  }
  const place = at + start + 1;
  if (CSS_TAG.test(before)) readCss(add, content, place);
  else if (/<[a-z][\w-]*[\s>]/i.test(content)) readCode(add, content, { at: place, isMarkup: true, depth: depth + 1 });
  else addText(add, content, { ...context, at: place, depth });
  for (const [from, to] of holes) readCode(add, code.slice(from + 2, to - 1), { at: at + from + 2, depth: depth + 1 });
}

/** Reads the `<style>` blocks of markup and gives the rest, with these blocks blank. */
function takeStyleBlocks(add, code, at) {
  const parts = [];
  let done = 0;
  const lower = code.toLowerCase();
  for (let start = lower.indexOf('<style'); start >= 0; start = lower.indexOf('<style', done)) {
    const open = lower.indexOf('>', start);
    const end = lower.indexOf('</style', open);
    if (open < 0 || end < 0) break;
    // Sass without braces and Stylus have another grammar.
    if (!/\blang=["']?(?:sass|styl)/.test(lower.slice(start, open))) readCss(add, code.slice(open + 1, end), at + open + 1);
    parts.push(code.slice(done, start), blank(code.slice(start, end)));
    done = end;
  }
  return parts.join('') + code.slice(done);
}

/** Adds every style that code or markup sets, with the texts in it. `at` is where the text starts. */
function readCode(add, source, { at = 0, isMarkup = false, isStyle = false, depth = 0 } = {}) {
  if (depth > MAX_DEPTH) return;
  const text = isMarkup ? takeStyleBlocks(add, source, at) : source;
  const { masked, literals } = readLiterals(text);
  const drawings = findDrawings(text, masked);
  const before = (index, from = 0) => Math.max(from, index - LOOK_BACK);
  const open = [{ start: 0, isStyle, opener: null }];
  const signs = masked.matchAll(/[{}()[\],;]/g);
  let sign = signs.next();
  let nextDrawing = 0;

  for (const literal of literals) {
    const { start, end } = literal;
    for (; !sign.done && sign.value.index < start; sign = signs.next()) {
      const { 0: bracket, index } = sign.value;
      if ('{(['.includes(bracket)) {
        const code = masked.slice(before(index), index);
        const above = open.at(-1);
        open.push({
          start: index + 1,
          isStyle: above.isStyle || STYLE_OPENER.test(bracket === '(' ? `${code}(` : code),
          opener: bracket === '{' ? /([\w.:@-]+)\s*=\s*$/.exec(code)?.[1] ?? null : null,
        });
      } else if (',;'.includes(bracket)) open.at(-1).start = index + 1;
      else if (open.length > 1) open.pop();
    }
    while (drawings[nextDrawing]?.end < start) nextDrawing += 1;
    const drawing = drawings[nextDrawing]?.start < start ? drawings[nextDrawing] : undefined;
    const top = open.at(-1);
    const from = before(start, top.start);
    const segment = masked.slice(from, start);
    // A color that something is compared with is not shown.
    if (/[=!]=\s*$/.test(segment) || /^\s*[=!]==?/.test(masked.slice(end, end + 10))) continue;
    const isStart = from === top.start;
    const context = {
      ...findKey(isStart ? text.slice(from, start) : '', segment, top.opener), isStyle: top.isStyle, drawing,
      tag: tagBefore(masked.slice(before(start), start)), depth,
    };
    if (literal.isTemplate) addTemplate(add, text, literal, { ...context, before: masked.slice(before(start), start), at });
    else addText(add, text.slice(start + 1, end - 1), { ...context, at: at + start + 1 });
  }
}

// ---- Files

const TOKEN_WORDS = /^(?:tokens?|themes?|colou?rs?|palettes?|variables|vars|tailwind)$/;
const OTHER_WORDS = /^(?:design|dark|light|brand|base|global|semantic|index|config|css|module|\d+)$/;

/** True for a file that is there to hold tokens, by its name or its folder, or because it builds a theme. */
function isTokenFile(file, text) {
  const [name, folder = ''] = file.split('/').reverse();
  const words = name.toLowerCase().split(/[._-]+/).filter(Boolean).slice(0, -1);
  // Palette.tsx is a component, with Palette.css beside it.
  const isComponent = /^[A-Z].*(?<!\.[cm]?[jt]s)$/.test(name) || MARKUP_FILES.includes(path.posix.extname(file));
  const isNamed = !isComponent && [folder.toLowerCase(), ...words].some((word) => TOKEN_WORDS.test(word))
    && words.every((word) => TOKEN_WORDS.test(word) || OTHER_WORDS.test(word));
  return isNamed || (CODE_FILES.includes(path.posix.extname(file))
    && /\b(?:createTheme|extendTheme|createGlobalTheme|createTokens|defineTokens|createSystem|definePreset)\s*\(/.test(text));
}

/** True for tests, stories and sample data: nobody uses them. */
const isTestFile = (file) => /\.(?:test|spec|stories|story|cy)\.[^/]+$|(?:^|\/)(?:__\w+__|tests?|e2e|cypress|fixtures|\.storybook)\//i.test(file);

/**
 * Every place in a file that sets how something looks, as [{at, name, value, place, names}]:
 *
 * - `at`: where the value starts in the text, or at most a few characters before
 * - `name`: the CSS property, or null
 * - `names`: whether a word such as "white" in the value is a color
 * - `place`: `style` when it is certainly shown like this, `unsure` when it may be something else, `variable` for a variable of
 *   Sass or Less at the top of a file, and `definition` for the value of a token
 *
 * Empty for a test, a drawing (`.svg`), a kind of file that it does not know, and Sass without braces.
 */
function findStyles(file, text) {
  const kind = path.posix.extname(file).toLowerCase();
  const styles = [];
  if (isTestFile(file)) return styles;
  const add = (style) => { if (!IS_MASK.test(style.name ?? '')) styles.push(style); };
  const isLogo = LOGO.test(path.posix.basename(file));
  if (STYLE_FILES.includes(kind)) readCss(add, text);
  else if (CODE_FILES.includes(kind) || MARKUP_FILES.includes(kind)) {
    readCode((style) => { if (!isLogo || style.place === 'style') add(style); }, text, { isMarkup: MARKUP_FILES.includes(kind) });
  }
  return styles.sort((a, b) => a.at - b.at);
}

module.exports = { findStyles, isTokenFile };
