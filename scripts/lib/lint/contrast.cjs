'use strict';

const { contrast } = require('../color.cjs');
const { DESIGNED } = require('../gates.cjs');
const { cleanText } = require('../text.cjs');
const { LIMITS, colorOf, isObject } = require('../token-values.cjs');

const NEEDS = { text: 'text needs', 'large-text': 'large text needs', ui: 'a part of the interface needs' };
/** Rounded down, so that a value below the limit never looks like the limit. */
const show = (value) => (Math.floor(value * 100) / 100).toFixed(2);
const quote = ({ text }) => cleanText(text, 60);

function checkPair(node, { on, use }, nodes) {
  const ground = nodes.get(on);
  // The rule "tokens" says what is wrong with such a pair.
  if (ground?.kind !== 'TOK' || !Object.hasOwn(LIMITS, use)) return [];
  const [above, below] = [colorOf(node, nodes), colorOf(ground, nodes)];
  const problem = (severity, message) => [{ id: node.id, file: node.file, message, severity }];
  const place = `on ${on}`;
  for (const [{ reason }, id] of [[above, node.id], [below, on]]) {
    if (reason) return problem('note', `The contrast ${place} is not known, because of ${id}: ${cleanText(reason)}. Check it in a picture of the screen`);
  }
  const value = contrast(above.text, below.text);
  if (value === null) {
    return problem('note', `The contrast ${place} is not known: ${quote(below)} is transparent, so it depends on what lies below it. `
      + 'Name the color that people see there, or check it in a picture of the screen');
  }
  if (value >= LIMITS[use]) return [];
  return problem('error', `${quote(above)} ${place} (${quote(below)}) has a contrast of ${show(value)}, and ${NEEDS[use]} ${LIMITS[use]}: `
    + 'change one of the two, or use the color for something else');
}

/** Each color that a TOK node says it stands on is far enough from it. */
function check({ slug, changeType, nodes }) {
  const isProject = slug === 'project';
  const own = [...nodes.values()].filter(({ kind, scope }) => kind === 'TOK' && scope === (isProject ? 'project' : 'feature'));
  const colors = own.filter(({ data }) => data.$type === 'color');
  const hasPairs = [...nodes.values()].some(({ kind, data }) => kind === 'TOK' && Array.isArray(data.pairs) && data.pairs.length);
  return [
    ...own.flatMap((node) => (Array.isArray(node.data.pairs) ? node.data.pairs : [])
      .flatMap((pair) => (isObject(pair) ? checkPair(node, pair, nodes) : []))),
    ...(colors.length > 1 && !hasPairs && (isProject || DESIGNED.includes(changeType)) ? [{
      id: null, file: colors[0].file, severity: 'note',
      message: 'No color says what it stands on, so no contrast was checked: add "pairs" to the colors of texts, icons and edges',
    }] : []),
  ];
}

module.exports = { rule: 'contrast', check };
