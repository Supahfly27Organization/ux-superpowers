'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { EVALS, copyFolder, readJson } = require('./files.cjs');

// The folder that an agent gets. Both sides get the same one. Nothing of `hidden`, and no reference, is ever in it. All of it is copied from
// files that are frozen, so it does not depend on the plugin of today.

const taskFolder = (set, name) => path.join(EVALS, 'scenarios', set, name);
const loadTask = (set, name) => ({ name, ...readJson(path.join(taskFolder(set, name), 'task.json')) });

/** Fills an empty folder with what the task starts from: the layers, the files of the task and its records of the plugin. */
function buildFixture(root, set, task) {
  const layers = [...(task.layers ?? []).map((layer) => path.join(EVALS, 'fixtures', layer)), path.join(taskFolder(set, task.name), 'folder'), path.join(EVALS, 'fixtures/records', set, task.name)];
  for (const layer of layers) if (fs.existsSync(layer)) copyFolder(layer, root);
}

module.exports = { buildFixture, loadTask, taskFolder };
