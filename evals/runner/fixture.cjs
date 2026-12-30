'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { EVALS, copyFolder, placeIn, readJson, unpackTexts, writeFile } = require('./files.cjs');

// The folder that an agent gets. Both sides get the same one. Nothing of `hidden`, and no reference, is ever in it. All of it is copied from
// files that are frozen, so it does not depend on the plugin of today.

const taskFolder = (set, name) => path.join(EVALS, 'scenarios', set, name);
const loadTask = (set, name) => ({ name, ...readJson(path.join(taskFolder(set, name), 'task.json')) });

/** Copies a layer of fixtures/ into a folder. The records of the plugin lie in one file for each layer. */
function copyLayer(name, root) {
  const layer = path.join(EVALS, 'fixtures', name);
  if (!name.startsWith('records/')) copyFolder(layer, root);
  else for (const [rel, text] of Object.entries(unpackTexts(readJson(`${layer}.json`)))) writeFile(placeIn(root, rel), text);
}

/** Fills an empty folder with what the task starts from: the layers, the files of the task and its records of the plugin. */
function buildFixture(root, set, task) {
  const own = path.join(taskFolder(set, task.name), 'folder');
  const records = `records/${set}/${task.name}`;
  for (const layer of task.layers ?? []) copyLayer(layer, root);
  if (fs.existsSync(own)) copyFolder(own, root);
  if (fs.existsSync(path.join(EVALS, 'fixtures', `${records}.json`))) copyLayer(records, root);
}

module.exports = { buildFixture, copyLayer, loadTask, taskFolder };
