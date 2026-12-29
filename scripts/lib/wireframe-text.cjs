'use strict';

const { decodeEntities, readMarkup } = require('./html.cjs');
const { cleanText } = require('./text.cjs');

// What a wireframe says, for somebody who cannot open it: the order of its parts, and the decisions in its notes.

/** Elements that are a part of a line. Everything else starts a new part. */
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'cite', 'code', 'em', 'i', 'kbd', 'mark', 'q', 's', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'br', 'wbr']);
const FIELDS = ['input', 'select', 'textarea'];
const SILENT_TYPES = ['hidden', 'submit', 'button', 'reset'];
/** An outline is there to find the parts. The attached page has all of them. */
const MAX_ORDER = 1200;
const MAX_NOTE = 1000;

const classesOf = ({ attributes }) => attributes.get('class')?.split(/\s+/) ?? [];

/** Collects texts into parts. */
function createParts() {
  const parts = [];
  let text = '';
  let isButton = false;
  const flush = () => {
    const part = cleanText(text, MAX_NOTE);
    if (part) parts.push(isButton ? `[${part}]` : part);
    text = '';
  };
  return {
    parts, flush,
    add(more) { text += more; },
    setButton(value) {
      flush();
      isButton = value;
    },
  };
}

/** The drawn states of a page as [{title, windows: [{width, order}], notes: [text]}]. */
function readWireframe(html) {
  const views = [];
  let view = null;
  let place = null; // What the text belongs to: "title", "window" or "note".
  let collected = createParts();
  let isNumber = false;
  const finish = () => {
    collected.flush();
    const { parts } = collected;
    if (parts.length && place === 'title') view.title = parts.join(' ');
    if (place === 'window') view.windows.at(-1).order = cleanText(parts.join(' | '), MAX_ORDER);
    if (parts.length && place === 'note') view.notes.push(parts.join(' '));
    collected = createParts();
    place = null;
  };
  const isLater = () => view.windows.length > 0 || view.notes.length > 0;

  for (const part of readMarkup(html)) {
    if (part.type === 'start') {
      const { name, attributes } = part;
      const classes = classesOf(part);
      if (classes.includes('view')) {
        if (view) finish();
        view = { title: '', windows: [], notes: [] };
        views.push(view);
      } else if (!view) continue;
      else if (classes.includes('window')) {
        finish();
        view.windows.push({ width: cleanText(attributes.get('data-window') ?? '', 20) || 'narrow', order: '' });
        place = 'window';
      } else if (classes.includes('notes')) {
        finish();
        place = 'notes';
      } else if (['note', 'notes'].includes(place) && name === 'li') {
        finish();
        place = 'note';
      } else if (!place && /^h[1-6]$/.test(name) && !isLater()) place = 'title';
      else if (name === 'button') collected.setButton(true);
      else if (FIELDS.includes(name) && !SILENT_TYPES.includes(attributes.get('type')?.toLowerCase())) collected.add(' [field] ');
      else if (classes.includes('n')) {
        isNumber = true;
        collected.add(' (');
      } else if (!INLINE.has(name)) collected.flush();
      else if (name === 'br') collected.add(' ');
    } else if (!view || part.type === 'raw') continue;
    else if (part.type === 'text') {
      if (place && place !== 'notes') collected.add(isNumber ? decodeEntities(part.text).trim() : decodeEntities(part.text));
    } else if (isNumber) {
      isNumber = false;
      collected.add(')');
    } else if (part.name === 'button') collected.setButton(false);
    else if (place === 'title' && /^h[1-6]$/.test(part.name)) finish();
    else if (place && place !== 'title' && !INLINE.has(part.name)) collected.flush();
  }
  if (view) finish();
  return views;
}

module.exports = { readWireframe };
