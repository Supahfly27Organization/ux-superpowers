'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { sha256, writeFile } = require('./files.cjs');
const { placesOf } = require('./places.cjs');
const { plan } = require('./plan.cjs');

// Pictures of both sides for people, under the names A and B. The key lies in another file, which they open when their choices are written
// down. What people choose is reported beside the result. It never decides.

/** Gives {folder, keyFile, pairs}. Only runs with pictures of both sides are in it. */
function makeBlind(set, { store, work }) {
  const { office } = placesOf(work);
  const folder = path.join(office, 'blind', set);
  const keyFile = path.join(office, `blind-key-${set}.json`);
  const found = store.all().filter((run) => run.set === set && !run.isPilot && run.status === 'done')
    .map((run) => ({ ...run, from: path.join(office, 'grading', run.name, 'hidden/pictures') })).filter(({ from }) => fs.existsSync(from));
  const key = {};
  fs.rmSync(folder, { recursive: true, force: true });
  for (const run of found) {
    if (!found.some((one) => one.task === run.task && one.repeat === run.repeat && one.side !== run.side)) continue;
    const pair = `${run.task}-${run.repeat}`;
    const isWithFirst = Number.parseInt(sha256(`${plan.seed} ${pair}`).slice(0, 8), 16) % 2 === 0;
    const letter = (run.side === 'with') === isWithFirst ? 'A' : 'B';
    key[pair] = { ...key[pair], [letter]: run.side };
    for (const picture of fs.readdirSync(run.from)) writeFile(path.join(folder, pair, `${letter}-${picture}`), fs.readFileSync(path.join(run.from, picture)));
  }
  writeFile(keyFile, key);
  return { folder, keyFile, pairs: Object.keys(key).length };
}

module.exports = { makeBlind };
