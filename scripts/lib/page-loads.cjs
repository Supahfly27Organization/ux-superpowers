'use strict';

const { decodeEntities, readMarkup } = require('./html.cjs');
const { cleanText } = require('./text.cjs');

// What a page would load or run. Only the file itself is signed, so nothing else may decide what people see.

/** With this line the browser itself loads and runs nothing that it does not name. It says what is allowed, so nothing can be forgotten. */
const POLICY = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; '
  + 'media-src data:; base-uri \'none\'; form-action \'none\'">';
const POLICY_TEXT = / content="([^"]*)"/.exec(POLICY)[1];

/** What can stand before that line, because it loads nothing. */
const BEFORE_POLICY = ['html', 'head', 'title'];
const FORBIDDEN = ['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'link', 'base'];
/** Attributes whose address the browser loads by itself. */
const LOADING = ['src', 'poster', 'background', 'href', 'xlink:href'];
/** Attributes with several addresses, or with one that nobody sees. A page that is one file needs none of them. */
const NEVER = ['srcset', 'imagesrcset', 'ping'];
/** Attributes that hold CSS. */
const STYLING = /^(?:style|fill|stroke|filter|mask|clip-path|cursor|marker(?:-\w+)?)$/;

/** A part of the page itself, or a picture, a font or a sound that stands in it. */
const isOwn = (address) => /^(?:$|#|data:(?:image|font|audio|video|application\/(?:x-)?font)[/\w.+-]*[;,])/i.test(address.trim());
/** A link leads to a page, to a file or to a person. Anything else with a colon could run something. */
const isLink = (address) => /^(?:https?:|mailto:|tel:|[^:&]*(?:$|[?#]))/i.test(address.trim());

/** A comment, a text in quotes, or whatever in CSS can name an address. */
const CSS_LOADS = /\/\*[^]*?(?:\*\/|$)|(?<![\w-])url\(\s*(?:"((?:[^"\\\n]|\\[^])*)"?|'((?:[^'\\\n]|\\[^])*)'?|([^"')\s][^)]*)?)\s*\)?|"(?:[^"\\\n]|\\[^])*"?|'(?:[^'\\\n]|\\[^])*'?|(@import(?![\w-])[^;{}]*|(?<![\w-])(?:-webkit-)?(?:image-set|image|cross-fade|src)\()/gi;

/** CSS without the escapes that classes such as "md:flex" and "bg-[var(--ink)]" need. A letter, a number or a line can spell any name, so those stay.
 * So does a comment: a backslash in it is no escape. */
const withoutSigns = (css) => css.replace(/\/\*[^]*?(?:\*\/|$)|\\[^\p{L}\p{N}\s_-]/gu, (text) => (text.startsWith('/*') ? text : '_'.repeat(text.length)));

/** What CSS would load, as [{what, index}]. Pictures and fonts can only stand in `url(data:...)`, so everything else is named. */
function cssLoads(css) {
  return [...css.matchAll(CSS_LOADS)].flatMap(({ 0: text, 1: double, 2: single, 3: plain, 4: other, index }) => {
    if (other) return [{ index, what: `${cleanText(other, 80)}${other.endsWith('(') ? ')' : ''} in its CSS` }];
    const address = double ?? single ?? plain;
    return !/^url/i.test(text) || isOwn(address ?? '') ? [] : [{ index, what: `the address ${cleanText(address, 80)} in its CSS` }];
  });
}

/** What an element would load or run by itself or when a person presses it. */
function elementLoads({ name, attributes }) {
  if (FORBIDDEN.includes(name)) {
    const address = attributes.get('src') ?? attributes.get('href') ?? attributes.get('data');
    return [`the element <${name}>${address ? ` with ${cleanText(address, 80)}` : ''}`];
  }
  // A link that a person follows loads nothing by itself.
  const isFine = ['a', 'area'].includes(name) ? isLink : isOwn;
  return [...attributes].flatMap(([key, written]) => {
    const value = decodeEntities(written);
    if (key === 'http-equiv' && !/^content-(?:security-policy|type)$/i.test(value.trim())) return [`${key}="${cleanText(value, 80)}" in <${name}>`];
    if (key.startsWith('on') || NEVER.includes(key)) return [`the attribute ${cleanText(key, 40)} in <${name}>`];
    if (LOADING.includes(key) && !isFine(value)) return [`the address ${cleanText(value, 80)} in <${name}>`];
    return STYLING.test(key) ? cssLoads(value).map(({ what }) => what) : [];
  });
}

/** Everything that the page would load or run, as [{line, what}]. */
function pageLoads(html) {
  const found = [];
  let line = 1;
  for (const part of readMarkup(html)) {
    if (part.type === 'raw' && part.name === 'style') {
      found.push(...cssLoads(withoutSigns(part.text)).map(({ what, index }) => ({ what, line: line + part.text.slice(0, index).split('\n').length - 1 })));
    }
    if (part.type !== 'start') continue;
    line = part.line;
    found.push(...elementLoads(part).map((what) => ({ what, line })));
  }
  return found;
}

/** Whether the policy stands on the page, before anything that could load. */
function hasPolicy(html) {
  for (const { type, name, attributes, text } of readMarkup(html)) {
    if (type === 'text' && /[^\s\ufeff]/.test(text)) return false; // It starts the body, and there the browser takes no policy.
    if (type !== 'start') continue;
    if (name === 'meta' && attributes.get('http-equiv')?.toLowerCase() === 'content-security-policy') return attributes.get('content') === POLICY_TEXT;
    if (!BEFORE_POLICY.includes(name) && !(name === 'meta' && !attributes.has('http-equiv'))) return false;
  }
  return false;
}

module.exports = { POLICY, cssLoads, hasPolicy, pageLoads, withoutSigns };
