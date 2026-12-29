'use strict';

const { readExistingTokens } = require('../lib/existing-tokens.cjs');
const { bullets } = require('../lib/support.cjs');
const { cleanText } = require('../lib/text.cjs');
const { colorKey } = require('../lib/token-values.cjs');

const show = (text) => cleanText(text, 100);

/** The lines about everything that has one `key` and more than one `other`. */
function repeated(title, tokens, key, other) {
  const groups = Map.groupBy(tokens, key);
  const lines = [...groups.values()].map((group) => [group, [...new Map(group.map((token) => [other(token).key, other(token).text])).values()]])
    .filter(([, others]) => others.length > 1).map(([[first], others]) => `${show(key === byName ? first.name : first.value)}: ${others.map(show).join(', ')}`);
  return lines.length ? [title, ...bullets(lines)] : [];
}
const byName = ({ name }) => name;
const byValue = ({ value }) => colorKey(value);

/** `ux tokens`: what the code has. The agents that design cannot run commands, so they get this list. */
function tokensCommand({ root, options: { json } }) {
  const tokens = readExistingTokens(root);
  if (json) return [JSON.stringify(tokens, null, 2)];
  if (!tokens.length) return ['The code has no tokens: no variables in CSS, no @theme and no JSON token file. Search the code for the values that it writes itself'];
  const files = Map.groupBy(tokens, ({ file }) => file);
  return [
    ...[...files].flatMap(([file, list]) => [`${show(file)}:`, ...bullets(list.map(({ name, value, line, where }) =>
      `${show(name)}: ${show(value)} (line ${line}${where ? `, in ${show(where)}` : ''})`))]),
    ...repeated('One value with several names:', tokens, byValue, ({ name }) => ({ key: name, text: name })),
    ...repeated('One name with several values:', tokens, byName, ({ value }) => ({ key: colorKey(value), text: value })),
    'Values that components write themselves are not in this list. Search the code for them.',
  ];
}

module.exports = { tokensCommand };
