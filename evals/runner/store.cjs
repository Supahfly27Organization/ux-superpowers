'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EVALS, LIMITS, REPOSITORY, hashOfAll, hashFolder, packTexts, placeIn, readJson, sha256, unpackTexts, writeFile } = require('./files.cjs');

// What is kept: evals/results/runs/<id>/ with run.json, message.md, files.json with what the agent wrote, and grade.json. All of it is committed,
// after each batch, so that everybody can grade again and nobody can drop a run without a trace. evals/results/tmp/ is only for this computer.

/** Everything that must not change after the first run. */
const FROZEN = ['scenarios', 'fixtures', 'runner'];
const frozenFile = path.join(EVALS, 'frozen.json');

/** The rules in README.md, from the heading "The rules" to the end of its part. */
const rulesText = (readme = fs.readFileSync(path.join(EVALS, 'README.md'), 'utf8')) => /^## The rules$[^]*?(?=^## )/m.exec(readme.replaceAll('\r\n', '\n'))?.[0] ?? '';
function hashFrozen() {
  const files = Object.fromEntries(FROZEN.flatMap((folder) => Object.entries(hashFolder(path.join(EVALS, folder))).map(([rel, hash]) => [`${folder}/${rel}`, hash])));
  return { ...files, 'README.md, The rules': sha256(rulesText()) };
}
const readFrozen = () => readJson(frozenFile);
/** The files that differ from the frozen ones. While there are any, nothing is prepared, graded or reported. */
function changedSinceFrozen() {
  const { files } = readFrozen();
  const now = hashFrozen();
  return [...new Set([...Object.keys(files), ...Object.keys(now)])].filter((rel) => files[rel] !== now[rel]).sort();
}

function openStore(folder = path.join(EVALS, 'results')) {
  const runs = path.join(folder, 'runs');
  const dirOf = (id) => placeIn(runs, id);
  const read = (id, name) => (fs.existsSync(path.join(dirOf(id), name)) ? readJson(path.join(dirOf(id), name)) : null);
  return {
    folder,
    dirOf,
    run: (id) => read(id, 'run.json'),
    grade: (id) => read(id, 'grade.json'),
    message: (id) => fs.readFileSync(path.join(dirOf(id), 'message.md'), 'utf8'),
    all: () => (fs.existsSync(runs) ? fs.readdirSync(runs).sort().map((id) => read(id, 'run.json')).filter(Boolean) : []),
    save: (id, name, content) => writeFile(path.join(dirOf(id), name), content),
    clear: (id) => fs.rmSync(path.join(dirOf(id), 'files.json'), { force: true }),
    // In one file, so that no path gets too long, and no tool of this repository takes a stored test or package.json for its own.
    saveFiles: (id, files) => writeFile(path.join(dirOf(id), 'files.json'), packTexts(files)),
    /** The files that the agent wrote, as {path: text}. */
    files: (id) => unpackTexts(read(id, 'files.json') ?? {}),
  };
}

/** A text without the places of this computer: the folder of the run becomes ".", the plugin "<kit>", the home folder "~". */
function withoutPlaces(text, { folder, kit, work }) {
  const literal = (part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Programs write one place in many ways: C:\a\b, C:/a/b, /c/a/b, and with two backslashes in JSON.
  const patternOf = (place) => {
    const [first, ...rest] = place.split(/[\\/]+/);
    const start = /^[a-z]:$/i.test(first) ? `(?:${first}|/${first[0]}(?=/))` : literal(first);
    return new RegExp(`${[start, ...rest.map(literal)].join('(?:\\\\{1,4}|/)')}(?![\\w-])`, /^[a-z]:$/i.test(first) ? 'gi' : 'g');
  };
  const places = [[folder, '.'], [kit, '<kit>'], [work, '<work>'], [work && `${work}-plugin`, '<plugin>'], [work && `${work}-office`, '<office>'], [REPOSITORY, '<repository>'], [os.homedir(), '~']];
  return places.filter(([place]) => place && place.length > 3).reduce((clean, [place, name]) => clean.replace(patternOf(place), () => name), text);
}

module.exports = { FROZEN, LIMITS, changedSinceFrozen, frozenFile, hashFrozen, hashOfAll, openStore, readFrozen, rulesText, withoutPlaces };
