'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { listFiles, runNode } = require('./files.cjs');

// Asks the plugin itself whether the folder of a task has what the skill needs, so that a skill is never compared where it has to stop.

function askPlugin(plugin, root, ...args) {
  const { out } = runNode([path.join(plugin, 'scripts/ux.cjs'), ...args, '--json'], { cwd: root });
  try {
    return JSON.parse(out);
  } catch {
    return null;
  }
}

/** What would make the skill of a set stop in this folder, as a list of sentences. `plugin` is the version that the runs use. */
function explainStops(root, { set, slug }, plugin) {
  const status = askPlugin(plugin, root, 'status');
  if (!status) return ['"ux status" cannot read the project'];
  const { checkpoints: project, invalid } = status.project;
  const feature = status.features.find((one) => one.feature === slug);
  const isPassed = (checkpoints, name) => (checkpoints?.[name]?.status === 'passed' ? [] : [`"${name}" has not passed: ${checkpoints?.[name]?.missing?.[0] ?? 'it is not there'}`]);
  const owners = [...(set === 'c1' ? [] : ['project']), ...(slug ? [slug] : [])];
  return [
    ...[...invalid, ...(feature?.invalid ?? [])].map(({ file }) => `${file} cannot be read`),
    ...(set === 'c1' ? [] : isPassed(project, 'foundation')),
    ...(slug && !feature ? [`There is no feature "${slug}"`] : []),
    ...(set === 'c1' && !Object.keys(feature?.nodes ?? {}).some((id) => id.startsWith('SCR-')) ? ['There is no screen (SCR)'] : []),
    ...(set === 'c5' ? ['structure', 'design', 'handoff'].flatMap((name) => isPassed(feature?.checkpoints, name)) : []),
    ...owners.flatMap((owner) => {
      const found = askPlugin(plugin, root, 'lint', owner);
      if (!Array.isArray(found)) return [`"ux lint ${owner}" gives no answer`];
      return found.filter(({ severity }) => severity === 'error').map(({ rule, id, message }) => `"ux lint ${owner}" reports an error (${rule}, ${id ?? 'no node'}): ${message}`);
    }),
  ];
}

/** Why person.cjs could not record a decision with this version of the plugin, as a list of sentences. */
function explainPerson(plugin) {
  const lib = (name) => JSON.stringify(path.join(plugin, 'scripts/lib', name));
  const code = `const a = require(${lib('requests.cjs')}); const b = require(${lib('support.cjs')}); const c = require(${lib('paths.cjs')}); if (![a.decideByHuman, a.openRequest, b.isSettledByApproval, c.findRoot].every((one) => typeof one === 'function')) process.exit(1)`;
  return runNode(['-e', code], { cwd: plugin }).exit === 0 ? [] : ['person.cjs does not fit this version of the plugin, so nobody could answer a request for approval'];
}

/** What is wrong with a copy of the plugin: a word about this evaluation, or a link to a file that was left out of it. */
function explainCopy(folder) {
  const pages = listFiles(folder).filter((rel) => rel.endsWith('.md'));
  return pages.flatMap((rel) => {
    const text = fs.readFileSync(path.join(folder, rel), 'utf8').replace(/```[^]*?```|`[^`\n]*`/g, '');
    const links = [...text.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)].map(([, target]) => target);
    return [
      ...(/\bevals\//.test(text) ? [`${rel} speaks of the evaluation`] : []),
      // The guides in docs/ also link to notes about the plugin itself. An agent that builds an app needs none of them.
      ...(rel.startsWith('docs/') ? [] : links.filter((target) => !fs.existsSync(path.join(folder, path.dirname(rel), target))).map((target) => `${rel} links to ${target}, which is not in the copy. Add it to PARTS or DOCS in kit.cjs before the first run`)),
    ];
  });
}

module.exports = { explainCopy, explainPerson, explainStops };
