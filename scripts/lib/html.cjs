'use strict';

// Reads HTML as a browser does, as far as the plugin needs it: tags, texts and what stands in scripts and styles.

/** After the start of these, everything up to their end is text. */
const TEXT_ONLY = ['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes'];
const COMMENT = /<!--(?:-?>|[^]*?(?:--!?>|$))|<[!?][^>]*>?|<\/[^>]*>?/y;
const START = /<([a-z][^\s/>]*)/iy;
const GAP = /[\s/]*/y;
const ATTRIBUTE = /([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)(?:"|$)|'([^']*)(?:'|$)|([^\s>]*)))?/y;
const END_NAME = /^<\/([a-z][^\s/>]*)/i;

function matchAt(pattern, text, index) {
  pattern.lastIndex = index;
  return pattern.exec(text);
}

/**
 * The parts of an HTML text in their order. Names are in lower case.
 * - {type: "start", name, attributes, line}: a start tag, with its attributes as a Map
 * - {type: "end", name}: an end tag
 * - {type: "text", text}: text as it is written, with its entities
 * - {type: "raw", name, text}: what stands in an element such as <script> or <title>
 */
function* readMarkup(text) {
  let [line, counted, from] = [1, 0, 0];
  let at = text.indexOf('<');
  while (at >= 0) {
    const skipped = matchAt(COMMENT, text, at);
    const start = skipped ? null : matchAt(START, text, at);
    if (!skipped && !start) {
      at = text.indexOf('<', at + 1); // It is only a character.
      continue;
    }
    if (at > from) yield { type: 'text', text: text.slice(from, at) };
    if (skipped) {
      const [, closed] = END_NAME.exec(skipped[0]) ?? [];
      if (closed) yield { type: 'end', name: closed.toLowerCase() };
      from = at + skipped[0].length;
      at = text.indexOf('<', from);
      continue;
    }
    for (; counted < at; counted += 1) if (text[counted] === '\n') line += 1;
    const name = start[1].toLowerCase();
    const attributes = new Map();
    let end = START.lastIndex;
    for (;;) {
      end += matchAt(GAP, text, end)[0].length;
      const found = matchAt(ATTRIBUTE, text, end);
      if (!found) break;
      end = ATTRIBUTE.lastIndex;
      const key = found[1].toLowerCase();
      // The first one counts.
      if (!attributes.has(key)) attributes.set(key, found[2] ?? found[3] ?? found[4] ?? '');
    }
    yield { type: 'start', name, attributes, line };
    from = text[end] === '>' ? end + 1 : end;
    if (TEXT_ONLY.includes(name)) {
      const close = new RegExp(`</${name}(?=[\\s/>])`, 'gi');
      close.lastIndex = from;
      const last = close.exec(text)?.index ?? text.length;
      yield { type: 'raw', name, text: text.slice(from, last) };
      from = last;
    }
    at = text.indexOf('<', from);
  }
  if (from < text.length) yield { type: 'text', text: text.slice(from) };
}

/** The start tags of an HTML text as {name, attributes, line}. */
function* readTags(text) {
  for (const part of readMarkup(text)) if (part.type === 'start') yield part;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Text with its most usual entities as characters. Others stay as they are written. */
const decodeEntities = (text) => text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|lt|gt|quot|apos|nbsp));/gi, (written, decimal, hex, name) => {
  if (name) return ENTITIES[name.toLowerCase()];
  const code = decimal ? Number(decimal) : parseInt(hex, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : written;
});

module.exports = { decodeEntities, readMarkup, readTags };
