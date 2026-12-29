'use strict';

const { parseColor } = require('./color.cjs');
const { canonicalJson, normalizeText, sha256 } = require('./hash.cjs');
const { POLICY, cssLoads } = require('./page-loads.cjs');
const { cleanText } = require('./text.cjs');
const { rawOf, referenceIn, textOf } = require('./token-values.cjs');
const { kindsByWords } = require('./type-tokens.cjs');

// The part of project/system.html that comes from tokens.json: the variables for the whole page, and a list of all tokens. The rest of the
// page is written by hand. The first mark holds two hashes, one of the tokens and one of what was written, so that `ux lint` sees a list that is
// old or was edited. A later version of ux can write another list without making the pages of today wrong.

const EMPTY_PLACE = '<!-- ux:tokens -->\n<!-- /ux:tokens -->';
const START = /<!-- ux:tokens(?: ([0-9a-f]{12}) ([0-9a-f]{12})\b)?[^\n]*?-->/g;
const END = '<!-- /ux:tokens -->';
/** No value is longer, unless tokens name each other again and again. */
const MAX_VALUE = 100_000;
const HINT = 'Up to the end mark, ux render project writes this from tokens.json. Do not edit it here.';

const shortHash = (text) => sha256(normalizeText(text)).slice(0, 12);
const escapeHtml = (text) => text.replace(/[&<>"]/g, (character) => `&#${character.codePointAt(0)};`);

// ---- Tokens as CSS

/** Whatever cannot stand in a name of CSS. All letters can, also those with an accent. */
const NO_NAME = /[^\w\u{a1}-\u{10ffff}-]+/gu;

/** The variable of a token. A name from a token file, such as color.ink, becomes one, and a token without a name has its ID. */
function variableOf({ id, data: { name } }) {
  const text = typeof name === 'string' ? cleanText(name, 1000) : '';
  if (!text) return `--${id}`;
  const plain = text.replace(NO_NAME, '-');
  if (plain === text && /^--./.test(text)) return text;
  return `--${plain.replace(/^-+|-+$/g, '') || id}`;
}

const themeOf = ({ data: { theme } }) => (typeof theme === 'string' ? cleanText(theme, 100).toLowerCase().replace(NO_NAME, '-') : '');

/** A list of typefaces with quotes around each name that is none in CSS, such as Source Serif 4 or O'Reilly Sans. */
const quoteFamilies = (text) => [...text.matchAll(/\s*("[^"]*"|'[^']*'|[^,]+?)\s*(?:,|$)/gy)]
  .map(([, one]) => (/^["'].*["']$|^-?[a-z_\u{a1}-\u{10ffff}][\w\u{a1}-\u{10ffff}-]*$/iu.test(one) ? one : `"${one.replaceAll('"', '')}"`)).join(', ');

/** Whether quotes and brackets close in their order. Otherwise a value would take the next ones with it. */
function isClosed(text) {
  const open = [];
  for (const [part] of text.matchAll(/"[^"]*"|'[^']*'|[^]/g)) {
    if (part === '(' || part === '[') open.push(part === '(' ? ')' : ']');
    else if (part === ')' || part === ']') {
      if (open.pop() !== part) return false;
    } else if (['"', "'", '!'].includes(part)) return false;
  }
  return !open.length;
}

/** The innermost `var()` of a value, with its name and what counts without a value for it. */
const VARIABLE = /var\(\s*(--[^\s,()]+)\s*(?:,((?:(?!var\()[^()]|\((?:(?!var\()[^()]|\([^()]*\))*\))*))?\)/gi;

const isToken = ({ kind }) => kind === 'TOK';
const NAMES_IN = /var\(\s*(--[^\s,()]+)/gi;
/** For each Map of nodes: the tokens by their variable, and for each theme the values that are known. */
const caches = new WeakMap();

/** The token that a name in `var()` means in a theme: the one of this theme, or else the one without a theme. */
function tokenOf(name, theme, byName) {
  const named = byName.get(name) ?? [];
  return named.find((one) => themeOf(one) === theme) ?? named.find((one) => !themeOf(one));
}

/**
 * The value of a token as it stands on the page, or null when CSS cannot take it. `{<ID>}` takes the value of that token. A name in `var()` has
 * another value in each theme, as in CSS, so a token without a theme can be asked for its value in one.
 */
function cssValue(node, nodes, theme = themeOf(node)) {
  if (!caches.has(nodes)) caches.set(nodes, { byName: Map.groupBy([...nodes.values()].filter(isToken), variableOf), themes: new Map() });
  const { byName, themes } = caches.get(nodes);
  if (!themes.has(theme)) themes.set(theme, new Map());
  const values = themes.get(theme);
  // The tokens that it needs come first. One that is already on the way leads back to itself, and has no value.
  const [waiting, started] = [[node], new Set()];
  while (waiting.length) {
    const one = waiting.at(-1);
    const text = isToken(one) ? textOf(one) : '';
    const other = nodes.get(referenceIn(text));
    const needs = started.has(one) || values.has(one) ? []
      : [other, ...[...text.matchAll(NAMES_IN)].map(([, name]) => tokenOf(name, theme, byName))].filter((next) => next && !values.has(next) && !started.has(next));
    started.add(one);
    if (needs.length) waiting.push(...needs);
    else {
      waiting.pop();
      const find = (name) => {
        const found = tokenOf(name, theme, byName);
        return found && { value: values.get(found) };
      };
      if (!values.has(one)) values.set(one, other ? values.get(other) ?? null : readValue(one, text, find));
    }
  }
  return values.get(node);
}

/** The value in the text of a token. `find` gives {value} for the name of a token, and nothing for another name. */
function readValue(node, written, find) {
  let text = written;
  for (let isLost = false; /var\(/i.test(text);) {
    const next = text.replace(VARIABLE, (_, name, fallback) => {
      const found = find(name);
      const value = found ? found.value : fallback?.trim();
      isLost ||= !value;
      return value;
    });
    if (isLost || next === text || next.length > MAX_VALUE) return null;
    text = next;
  }
  if (!text || /[<>\\\n\r\f\0]|\/\*|^\[/.test(text)) return null;
  // In quotes and in an address these end nothing.
  if (/[{};]/.test(text.replace(/"[^"]*"|'[^']*'|url\([^()"'\s]*\)/gi, ' '))) return null;
  if (node.data.$type === 'cubicBezier' && Array.isArray(rawOf(node))) return `cubic-bezier(${text})`;
  const value = node.data.$type === 'fontFamily' ? quoteFamilies(text) : text;
  return value && isClosed(value) && !cssLoads(value).length ? value : null;
}

// ---- The list

/** The groups of the list, each with its heading. The name of a group is also the class that draws a sample of the value. */
const GROUPS = { color: 'Colors', family: 'Typefaces', size: 'Text sizes', weight: 'Weights', height: 'Line heights', distance: 'Distances',
  corner: 'Corners', shadow: 'Shadows', other: 'Other values' };
const TYPES = { color: 'color', fontFamily: 'family', fontWeight: 'weight', shadow: 'shadow' };

function groupOf({ id, data: { $type, name, title } }, value) {
  if (TYPES[$type]) return TYPES[$type];
  if (value && parseColor(value)) return 'color';
  if (!['dimension', 'number', undefined].includes($type)) return 'other';
  const css = typeof name === 'string' ? name : undefined;
  const [kind] = kindsByWords({ name: css, words: `${title} ${id.replace(/^TOK-|-[a-z2-7]{4}$/g, '')}` });
  return kind ?? (value && /^[\d.]+(?:px|rem)$/.test(value) ? 'distance' : 'other');
}

/** Everything about the tokens that the page shows. `inThemes` has the themes in which a token without one has another value, by its `var()`. */
function itemsOf(nodes) {
  const tokens = [...nodes.values()].filter(isToken);
  const names = new Map([...Map.groupBy(tokens.filter(themeOf), themeOf)].map(([theme, list]) => [theme, new Set(list.map(variableOf))]));
  return tokens.map((node) => {
    const [value, theme] = [cssValue(node, nodes), themeOf(node)];
    const others = theme ? [] : [...names].filter(([, own]) => !own.has(variableOf(node))).map(([one]) => [one, cssValue(node, nodes, one)])
      .filter(([, other]) => other !== null && other !== value);
    return {
      id: node.id, name: variableOf(node), theme, title: cleanText(node.data.title), value, written: cleanText(textOf(node), 200), group: groupOf(node, value),
      ...(others.length ? { inThemes: Object.fromEntries(others) } : {}),
    };
  });
}

/** The look of the list and of the frame around the examples. Its classes start with "ux-", and it leaves the components alone. */
const FRAME = `.ux-tokens { background: #fff; color: #222; font: 14px/1.4 system-ui, sans-serif; padding: 16px; }
.ux-tokens .ux-group { font: 600 16px/1.4 system-ui, sans-serif; margin: 24px 0 8px; }
.ux-token { align-items: center; border-top: 1px solid #ddd; display: grid; gap: 4px 16px; grid-template-columns: 72px minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2fr); padding: 6px 0; }
.ux-token > * { overflow-wrap: anywhere; }
.ux-sample { min-height: 20px; }
.ux-color { background: var(--ux); border: 1px solid #888; height: 32px; }
.ux-family { font-family: var(--ux); font-size: 20px; }
.ux-size { font-size: var(--ux); line-height: 1.1; }
.ux-weight { font-size: 20px; font-weight: var(--ux); }
.ux-distance { background: #888; height: 12px; min-height: 0; width: var(--ux); }
.ux-corner { border: 1px solid #888; border-radius: var(--ux); height: 40px; }
.ux-shadow { background: #fff; box-shadow: var(--ux); height: 32px; }
section[id^="CMP-"] { overflow-x: auto; padding: 24px 16px; }
section[id^="CMP-"]::before { content: attr(id); }
[data-show-variant], [data-show-state], [data-show-width] { contain: layout; margin: 0 0 24px; }
[data-show-variant]::before, [data-show-state]::before, [data-show-width]::before { content: attr(data-show-variant) " " attr(data-show-state) " " attr(data-show-width); }
section[id^="CMP-"]::before, [data-show-variant]::before, [data-show-state]::before, [data-show-width]::before { background: #fff; color: #555; display: block; font: 12px/1.6 system-ui, sans-serif; margin: 0 0 8px; padding: 0 6px; width: fit-content; }
[data-show-width] { container-type: inline-size; }
[data-show-width="narrow"] { width: 360px; }
[data-show-width="wide"] { width: 1200px; }
@media (max-width: 600px) { .ux-token { grid-template-columns: 72px minmax(0, 1fr); } }`;

const block = (selector, items) => [`${selector} {`, ...items.map(({ name, value }) => `${name}: ${value};`), '}'];
const SAMPLES = { family: 'Aa Gg 123', size: 'Aa', weight: 'Aa' };

function toRow({ id, name, theme, title, value, written, group, inThemes = {} }) {
  const sample = value === null ? '<span class="ux-sample"></span>'
    : `<span class="ux-sample ux-${group}" style="--ux: ${escapeHtml(value)}">${SAMPLES[group] ?? ''}</span>`;
  // A token that names another one has its value.
  const own = value === null ? `${written || 'no value'} (cannot be shown)` : written.startsWith('{') ? `${value}, as ${written}` : written;
  const shown = [own, ...Object.entries(inThemes).map(([one, other]) => `${one}: ${other}`)].join(', ');
  return `<div class="ux-token" id="${id}">${sample}<code>${escapeHtml(name)}</code><code>${escapeHtml(shown)}</code>`
    + `<span>${escapeHtml(theme ? `${title} (${theme})` : title)}</span></div>`;
}

/** Everything between the two marks, and the marks. */
function renderTokens(nodes) {
  const items = itemsOf(nodes);
  const shown = items.filter(({ value }) => value !== null);
  // Of two values for one name in the same theme, the first one counts. Lint asks about the other.
  const first = (list) => [...Map.groupBy(list, ({ name }) => name).values()].map(([one]) => one);
  const plain = first(shown.filter(({ theme }) => !theme));
  const themes = Map.groupBy(shown.filter(({ theme }) => theme), ({ theme }) => theme);
  /** The tokens of a theme, and those without one that have another value there. */
  const inTheme = (theme, list) => first([...list, ...plain.filter(({ inThemes }) => inThemes?.[theme]).map(({ name, inThemes }) => ({ name, value: inThemes[theme] }))]);
  const groups = Map.groupBy(items, ({ group }) => group);
  const content = [
    '<style>', ...block(':root', plain),
    ...[...themes].flatMap(([theme, list]) => block(`:root:has(#ux-theme-${theme}:checked)`, inTheme(theme, list))), FRAME, '</style>',
    '<div class="ux-tokens">',
    ...[...themes.keys()].map((theme) => `<label><input type="checkbox" id="ux-theme-${theme}"> ${theme}</label>`),
    ...Object.entries(GROUPS).filter(([group]) => groups.has(group))
      .flatMap(([group, heading]) => [`<p class="ux-group">${heading}</p>`, ...groups.get(group).map(toRow)]),
    '</div>',
  ].join('\n');
  return `<!-- ux:tokens ${shortHash(canonicalJson(items))} ${shortHash(content)} ${HINT} -->\n${content}\n${END}`;
}

// ---- The page

/**
 * The place for the tokens as {from, to, tokens, isWritten, isFree}, or null when it is not there exactly once. `isWritten` says that it is as ux
 * wrote it. When it is not free, somebody else wrote something there.
 */
function findPlace(text) {
  const starts = [...text.matchAll(START)];
  const at = text.indexOf(END);
  if (starts.length !== 1 || at < starts[0].index || text.indexOf(END, at + 1) >= 0) return null;
  const [{ 0: mark, 1: tokens = null, 2: written, index: from }] = starts;
  const content = text.slice(from + mark.length, at).replaceAll('\r\n', '\n').replace(/^\n|\n$/g, '');
  const isWritten = shortHash(content) === written;
  const isEmpty = !content.trim() && (tokens !== null || EMPTY_PLACE.startsWith(`${mark}\n`));
  return { from, to: at + END.length, tokens, isWritten, isFree: isWritten || isEmpty };
}

/** What to do with something between the marks that ux did not write. */
const KEEP_ADVICE = 'has something between the marks of the tokens that was not written by ux. Move it below the end mark, and change values in tokens.json. '
  + 'Then put these two lines in the place of the marks and all that is left between them, and run ux render project:';

/** Whether the list on the page is that of the tokens. */
const isCurrent = ({ tokens }, nodes) => tokens === shortHash(canonicalJson(itemsOf(nodes)));

/** The page with the tokens of today as {page}, or as {problem} when that would delete something or there is no place. Line ends stay as they are. */
function putTokens(text, nodes) {
  const place = findPlace(text);
  if (!place) return { problem: 'has no place for the tokens, so it was left as it is. Add these two lines once, before the components:' };
  if (!place.isFree) return { problem: `was left as it is, because it ${KEEP_ADVICE}` };
  if (place.isWritten && isCurrent(place, nodes)) return { page: text };
  const written = renderTokens(nodes);
  return { page: text.slice(0, place.from) + (text.includes('\r\n') ? written.replaceAll('\n', '\r\n') : written) + text.slice(place.to) };
}

/** A page without components. */
const newPage = (nodes) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
${POLICY}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The system: tokens and components</title>
<body>
${renderTokens(nodes)}

<!-- The components, in the order in which they were made. A new one goes to the end of the page. -->
`;

module.exports = { EMPTY_PLACE, KEEP_ADVICE, cssValue, findPlace, isCurrent, newPage, putTokens, themeOf, variableOf };
