'use strict';

const { BY_HAND, MAX_DEPTH, profileOf, scanStacks, titleOf } = require('../lib/stack.cjs');
const { bullets } = require('../lib/support.cjs');
const { cleanText } = require('../lib/text.cjs');

const TOPICS = { router: 'Router', state: 'State and data', styling: 'Styling', tests: 'Tests', linter: 'Linter' };

function describe(stack) {
  const { file, note } = profileOf(stack);
  const versions = Object.entries(stack.versions).map(([name, { value, resolved }]) =>
    `${name} ${cleanText(value ?? '(no range)')}, ${resolved ? `installed: ${cleanText(resolved)}` : 'no installed version found'}`);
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
  const { stacks, unreadable, isPartial } = scanStacks(root, BY_HAND);
  const notes = [
    ...unreadable.map((file) => `${cleanText(file)} was left out: it cannot be read. Repair its JSON`),
    ...(isPartial ? ['Not all folders of the project were searched, because it is very large or slow to read. A client may be missing'] : []),
  ];
  if (json) {
    // The JSON has no place for them.
    for (const note of notes) process.stderr.write(`${note}\n`);
    return [JSON.stringify(stacks, null, 2)];
  }
  const none = `No UI framework was found in the package.json files of this folder and ${MAX_DEPTH} levels below it`;
  return [
    ...(stacks.length ? stacks.flatMap((stack, i) => [...(i ? [''] : []), ...describe(stack)]) : [none]),
    ...notes,
  ];
}

module.exports = { stackCommand };
