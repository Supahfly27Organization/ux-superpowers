'use strict';

const { loadFeature } = require('./artifacts.cjs');
const { findColors, parseColor } = require('./color.cjs');
const { colorKey, knownColors } = require('./token-values.cjs');

// For a script of a reviewer that has the running app open in Playwright: the colors on the page that no token has. The rule "tokens"
// of ux lint reads the code. A color that a browser, a package or a calculation adds is only there when the app runs.

const MAX_LISTED = 200;
/** Notations that browsers use for the result of a calculation. */
const OTHER_NOTATION = /\b(?:color|lab|lch|oklab|color-mix)\([^()]*\)/g;

/** Runs in the browser, so it can use nothing from outside: every color that a person can see, as {element, property, value}. */
function readColors() {
  const { document, getComputedStyle, NodeFilter } = globalThis;
  const found = [];
  const nameOf = (element) => {
    const id = element.id ? `#${element.id}` : '';
    const classes = [...element.classList].slice(0, 3).map((name) => `.${name}`).join('');
    return `${element.localName}${id}${classes}`;
  };
  // Only these show their text as a value. A button has one too, and shows what is inside it.
  const shownBy = {
    input: ({ value }) => value, textarea: ({ value }) => value, select: ({ selectedOptions }) => selectedOptions[0]?.text.trim(),
  };
  const hasText = (element) => (Object.hasOwn(shownBy, element.localName) ? Boolean(shownBy[element.localName](element))
    : [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim()));
  const readStyle = (name, style, { text, isShape }) => {
    const add = (property, isSeen = true, label = property) => {
      const value = style.getPropertyValue(property);
      if (isSeen && value && value !== 'none') found.push({ element: name, property: label, value });
    };
    add('color', text);
    add('text-decoration-color', text && style.textDecorationLine !== 'none');
    add('text-shadow', text);
    add('background-color');
    add('background-image');
    add('box-shadow');
    for (const side of ['top', 'right', 'bottom', 'left']) {
      add(`border-${side}-color`, parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0, 'border-color');
    }
    add('outline-color', style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0);
    add('fill', isShape);
    add('stroke', isShape);
  };
  const readTree = (top) => {
    const walker = document.createTreeWalker(top, NodeFilter.SHOW_ELEMENT);
    for (let element = walker.nextNode(); element; element = walker.nextNode()) {
      if (element.shadowRoot) readTree(element.shadowRoot);
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const name = nameOf(element);
      const isShape = typeof element.getBBox === 'function' && !['svg', 'g'].includes(element.localName);
      readStyle(name, getComputedStyle(element), { text: hasText(element), isShape });
      if (element.placeholder && !element.value) {
        found.push({ element: `${name}::placeholder`, property: 'color', value: getComputedStyle(element, '::placeholder').color });
      }
      for (const part of ['::before', '::after']) {
        const style = getComputedStyle(element, part);
        if (!['none', 'normal'].includes(style.content)) readStyle(`${name}${part}`, style, { text: !/^""$/.test(style.content), isShape: false });
      }
    }
  };
  readTree(document);
  return found;
}

/** The colors in a value of the browser, without those that nobody can see. */
function colorsIn(value) {
  const plain = parseColor(value);
  if (plain) return plain.alpha ? [value] : [];
  return [...new Set([...findColors(value).map(({ text }) => text), ...(value.match(OTHER_NOTATION) ?? [])])];
}

/**
 * The colors on the page as it is now that no TOK node of the feature or the project has, as [{element, property, value, count}].
 * `page` is a page of Playwright. Call it again in each state, and while a control has the focus or the pointer. Pictures and frames are not
 * read, and a color that is a token but the wrong one is not found.
 */
async function findUnknownColors(page, { root, feature }) {
  const { nodes, invalid } = loadFeature(root, feature);
  if (invalid.length) throw new Error(`The tokens cannot be read: ${invalid[0].file}: ${invalid[0].message}`);
  const known = knownColors(nodes);
  if (!known.size) throw new Error('The project has no color among its TOK nodes, so there is nothing to compare with');
  const unknown = new Map();
  for (const { element, property, value } of await page.evaluate(readColors)) {
    for (const color of colorsIn(value).filter((one) => !known.has(colorKey(one)))) {
      const key = JSON.stringify([element, property, color]);
      const entry = unknown.get(key) ?? { element, property, value: color, count: 0 };
      entry.count += 1;
      unknown.set(key, entry);
    }
  }
  return [...unknown.values()].slice(0, MAX_LISTED);
}

module.exports = { findUnknownColors };
