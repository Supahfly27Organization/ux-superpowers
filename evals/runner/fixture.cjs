'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EVALS, REPOSITORY, copyFolder, readJson, runNode, writeFile } = require('./files.cjs');

// The folder that an agent gets. Both sides get the same one. Nothing of `hidden`, and no reference, is ever in it.

const taskFolder = (set, name) => path.join(EVALS, 'scenarios', set, name);
const loadTask = (set, name) => ({ name, ...readJson(path.join(taskFolder(set, name), 'task.json')) });

function ux(root, ...args) {
  const { exit, out } = runNode([path.join(REPOSITORY, 'scripts', 'ux.cjs'), ...args], { cwd: root });
  if (exit !== 0) throw new Error(`ux ${args.join(' ')} failed in the fixture: ${out}`);
}

/** The records of a design that is finished, and its export taken in with "ux design import", as in a real project. */
function addDesign(root, set, { name, slug, title, screen, criteria }) {
  const folder = `docs/ux-superpowers/features/${slug}`;
  const node = (id, kind, more, deps = []) => ({ id, kind, title: more.title, deps, ...more });
  writeFile(path.join(root, 'docs/ux-superpowers/config.json'), { schema: 'ux/config@1', ui: { include: ['src/**/*.tsx', 'src/**/*.css'] } });
  writeFile(path.join(root, folder, 'feature.json'), { schema: 'ux/feature@1', slug, title, changeType: 'feature', sources: [], documents: [] });
  writeFile(path.join(root, folder, 'screens.json'), {
    schema: 'ux/nodes@1', nodes: [node(screen.id, 'SCR', { title: screen.title, states: screen.states, behavior: screen.behavior })],
  });
  writeFile(path.join(root, folder, 'handoff.json'), { schema: 'ux/nodes@1', nodes: criteria.map(({ id, ...more }) => node(id, 'AC', more, [screen.id])) });
  ux(root, 'design', 'request', slug);
  const back = fs.mkdtempSync(path.join(os.tmpdir(), 'ux design '));
  try {
    fs.copyFileSync(path.join(taskFolder(set, name), 'export.html'), path.join(back, `${screen.id}--default--wide.html`));
    ux(root, 'design', 'import', slug, back, '--fidelity', 'html');
  } finally {
    fs.rmSync(back, { recursive: true, force: true });
  }
}

/** Fills an empty folder with what the task starts from: the layers, the files of the task and the imported design. */
function buildFixture(root, set, task) {
  for (const layer of task.layers ?? []) copyFolder(path.join(EVALS, 'fixtures', layer), root);
  const own = path.join(taskFolder(set, task.name), 'folder');
  if (fs.existsSync(own)) copyFolder(own, root);
  if (task.screen) addDesign(root, set, task);
}

module.exports = { buildFixture, loadTask, taskFolder };
