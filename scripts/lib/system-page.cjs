'use strict';

const { parseColor } = require('./color.cjs');
const { canonicalJson, normalizeText, sha256 } = require('./hash.cjs');
const { cleanText } = require('./text.cjs');
const { rawOf, referenceIn, textOf } = require('./token-values.cjs');
const { kindsByWords } = require('./type-tokens.cjs');

// The part of project/system.html that comes from tokens.json: the variables for the whole page, and a list of all tokens. The rest of the
// page is written by hand. The first mark holds two hashes, one of the tokens and one of what was written, so that `ux lint` sees a list that is
// old or was edited. A later version of ux can write another list without making the pages of today wrong.

const EMPTY_PLACE = '<!-- ux:tokens -->\n<!-- /ux:tokens -->';
const START = /<!-- ux:tokens(?: ([0-9a-f]{12}) ([0-9a-f]{12})\b)?[^\n]*?-->/g;
const END = '<!-- /ux:tokens -->';
const HINT = 'Up to the end mark, ux render project writes this from tokens.json. Do not edit it here.';

const shortHash = (text) => sha256(normalizeText(text)).slice(0, 12);
const escapeHtml = (text) => text.replace(/[&<>"]/g, (character) => `&#${character.codePointAt(0)};`);

// ---- Tokens as CSS

/** The variable of a token. A name from a token file, such as color.ink, becomes one, and a token without a name has its ID. */
function variableOf({ id, data: { name } }) {
  if (typeof name !== 'string' || !name.trim()) return `--${id}`;
  const text = name.trim();
  return /^--[\w-]+$/.test(text) ? text : `--${text.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '')}`;
}

const themeOf = ({ data: { theme } }) => (typeof theme === 'string' ? theme.trim().toLowerCase().replace(/[^\w-]+/g, '-') : '');

/** Names of typefaces in quotes, because "Source Serif 4" without them is no CSS. */
const quoteFamilies = (text) => (/["']/.test(text) ? text
  : text.split(',').map((one) => one.trim()).map((one) => (one.includes(' ') ? `"${one}"` : one)).join(', '));

/** The value of a token as it stands on the page, or null when CSS cannot take it. A token that names another one follows it. */
function cssValue(node, nodes) {
  const text = textOf(node);
  const other = nodes.get(referenceIn(text));
  if (other) return other.kind === 'TOK' ? `var(${variableOf(other)})` : null;
  if (!text || /[{}<>;\\\n]|\/\*|^\[/.test(text) || (text.match(/"/g) ?? []).length % 2) return null;
  if ((text.match(/\(/g) ?? []).length !== (text.match(/\)/g) ?? []).length) return null;
  if (node.data.$type === 'cubicBezier' && Array.isArray(rawOf(node))) return `cubic-bezier(${text})`;
  return node.data.$type === 'fontFamily' ? quoteFamilies(text) : text;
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

/** Everything about the tokens that the page shows. */
const itemsOf = (nodes) => [...nodes.values()].filter(({ kind }) => kind === 'TOK').map((node) => {
  const value = cssValue(node, nodes);
  return {
    id: node.id, name: variableOf(node), theme: themeOf(node), title: cleanText(node.data.title), value, written: cleanText(textOf(node), 200), group: groupOf(node, value),
  };
});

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

function toRow({ id, name, theme, title, value, written, group }) {
  const sample = value === null ? '<span class="ux-sample"></span>'
    : `<span class="ux-sample ux-${group}" style="--ux: ${escapeHtml(value)}">${SAMPLES[group] ?? ''}</span>`;
  const shown = value === null ? `${written || 'no value'} (cannot be shown)` : written;
  return `<div class="ux-token" id="${id}">${sample}<code>${escapeHtml(name)}</code><code>${escapeHtml(shown)}</code>`
    + `<span>${escapeHtml(theme ? `${title} (${theme})` : title)}</span></div>`;
}

/** Everything between the two marks, and the marks. */
function renderTokens(nodes) {
  const items = itemsOf(nodes);
  const shown = items.filter(({ value }) => value !== null);
  // Of two values without a theme for one name, the first one counts. Lint asks about the other.
  const first = [...Map.groupBy(shown.filter(({ theme }) => !theme), ({ name }) => name).values()].map(([one]) => one);
  const themes = Map.groupBy(shown.filter(({ theme }) => theme), ({ theme }) => theme);
  const groups = Map.groupBy(items, ({ group }) => group);
  const content = [
    '<style>', ...block(':root', first), ...[...themes].flatMap(([theme, list]) => block(`:root:has(#ux-theme-${theme}:checked)`, list)), FRAME, '</style>',
    '<div class="ux-tokens">',
    ...[...themes.keys()].map((theme) => `<label><input type="checkbox" id="ux-theme-${theme}"> ${theme}</label>`),
    ...Object.entries(GROUPS).filter(([group]) => groups.has(group))
      .flatMap(([group, heading]) => [`<p class="ux-group">${heading}</p>`, ...groups.get(group).map(toRow)]),
    '</div>',
  ].join('\n');
  return `<!-- ux:tokens ${shortHash(canonicalJson(items))} ${shortHash(content)} ${HINT} -->\n${content}\n${END}`;
}

// ---- The page

/** The place for the tokens as {from, to, tokens, isIntact}, or null when it is not there exactly once. */
function findPlace(text) {
  const starts = [...text.matchAll(START)];
  const at = text.indexOf(END);
  if (starts.length !== 1 || at < starts[0].index || text.indexOf(END, at + 1) >= 0) return null;
  const [{ 0: mark, 1: tokens = null, 2: written, index: from }] = starts;
  const content = text.slice(from + mark.length, at).replaceAll('\r\n', '\n').replace(/^\n|\n$/g, '');
  return { from, to: at + END.length, tokens, isIntact: shortHash(content) === written };
}

/** Whether the list on the page is that of the tokens. */
const isCurrent = ({ tokens }, nodes) => tokens === shortHash(canonicalJson(itemsOf(nodes)));

/** The page with the tokens of today, or null when it has no place for them. Line ends stay as they are. */
function putTokens(text, nodes) {
  const place = findPlace(text);
  if (!place) return null;
  if (place.isIntact && isCurrent(place, nodes)) return text;
  const written = renderTokens(nodes);
  return text.slice(0, place.from) + (text.includes('\r\n') ? written.replaceAll('\n', '\r\n') : written) + text.slice(place.to);
}

/** A page without components. */
const newPage = (nodes) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The system: tokens and components</title>
<body>
${renderTokens(nodes)}

<!-- The components, in the order in which they were made. A new one goes to the end of the page. -->
`;

module.exports = { EMPTY_PLACE, cssValue, findPlace, isCurrent, newPage, putTokens, themeOf, variableOf };
