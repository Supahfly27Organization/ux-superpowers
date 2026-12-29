'use strict';

const fs = require('node:fs');
const path = require('node:path');

// The three folders on this computer, all outside of the repository.
//
// <work>          the installed packages and the folder of each run that is on its way. The prompts name it
// <work>-plugin   the copies of the plugin. Only the prompts of the side with the plugin name it
// <work>-office   everything that no agent may see: prompts, finished runs, hidden tests, keys. No prompt names it

const placesOf = (work) => ({ work, runs: path.join(work, 'runs'), plugin: `${work}-plugin`, office: `${work}-office` });

/** Lets the programs that grade in the office find the packages of the work folder. */
function linkPackages(work) {
  const link = path.join(placesOf(work).office, 'node_modules');
  const target = path.join(work, 'node_modules');
  if (fs.existsSync(link) || !fs.existsSync(target)) return;
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(target, link, 'junction');
}

module.exports = { linkPackages, placesOf };
