'use strict';

const { MAX_DEPTH, profileOf, scanStacks, titleOf } = require('../lib/stack.cjs');
const { bullets } = require('../lib/support.cjs');
const { cleanText } = require('../lib/text.cjs');

const TOPICS = { router: 'Router', state: 'State and data', styling: 'Styling', tests: 'Tests', linter: 'Linter' };

function describe(stack) {
  const { file, note } = profileOf(stack);
  const versions = Object.entries(stack.versions).map(([name, { value, resolved }]) =>
    `${name} ${cleanText(value ?? '(no range)')}, ${resolved ? `installed: ${cleanText(resolved)}` : 'not installed'}`);
  const topics = Object.entries(TOPICS).map(([topic, title]) =>
    `${title}: ${stack[topic].join(', ') || 'no known package, so look at the code'}`);
  const scripts = Object.entries(stack.scripts).map(([name, command]) => `${cleanText(name)}: ${cleanText(command)}`);
  return [
    `${cleanText(stack.folder)}: ${titleOf(stack)}`,
    ...bullets(topics),
    '  Versions:', ...bullets(versions, '    '),
    ...(scripts.length ? ['  Scripts:', ...bullets(scripts, '    ')] : ['  Scripts: none']),
    ...(note ? [`  ${note}`] : []),
    ...(file ? [`  Profile: ${file}`] : []),
  ];
}

/** `ux stack`. Finding nothing is no error: a project can have no UI yet. */
function stackCommand({ root, options: { json } }) {
  const { stacks, unreadable, isPartial } = scanStacks(root);
  if (json) return [JSON.stringify(stacks, null, 2)];
  const none = `No UI framework was found in the package.json files of this folder and ${MAX_DEPTH} levels below it`;
  return [
    ...(stacks.length ? stacks.flatMap((stack, i) => [...(i ? [''] : []), ...describe(stack)]) : [none]),
    ...unreadable.map((file) => `${cleanText(file)} was left out: it cannot be read. Repair its JSON`),
    ...(isPartial ? ['The project has more folders than were searched, so a client may be missing here'] : []),
  ];
}

module.exports = { stackCommand };
