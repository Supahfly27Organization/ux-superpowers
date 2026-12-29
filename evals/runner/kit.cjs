'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { REPOSITORY, hashOfAll, listFiles, readJson, writeFile } = require('./files.cjs');
const { hashBuffer } = require('../../scripts/lib/hash.cjs');

// The copy of the plugin that an agent gets. It holds what the plugin needs to work, and nothing of this evaluation: whoever reads around in
// it must not find the tasks, the planted faults or a word about a comparison.

const PARTS = ['.claude-plugin', 'agents', 'commands', 'hooks', 'profiles', 'providers', 'references', 'schemas', 'scripts', 'skills'];
/** Guides that the skills link to. The others speak of the project, its plans and its evaluation. */
const DOCS = ['browser-checks.md', 'ci.md', 'claude-design-integration.md', 'configuration.md', 'hooks.md', 'lint-rules.md', 'unit-test-reports.md'];

function readKit(repository = REPOSITORY) {
  const inside = PARTS.filter((part) => fs.existsSync(path.join(repository, part))).flatMap((part) => listFiles(path.join(repository, part)).map((rel) => `${part}/${rel}`));
  const files = [...inside, ...DOCS.filter((name) => fs.existsSync(path.join(repository, 'docs', name))).map((name) => `docs/${name}`), 'package.json', 'LICENSE'];
  return Object.fromEntries(files.sort().map((rel) => [rel, fs.readFileSync(path.join(repository, rel))]));
}

/** Copies the plugin into the work folder, unless this version is there. Gives {folder, hash}. */
function placeKit(work, repository = REPOSITORY) {
  const files = readKit(repository);
  const hash = hashOfAll(Object.fromEntries(Object.entries(files).map(([rel, content]) => [rel, hashBuffer(content)])));
  const folder = path.join(work, `kit-${hash.slice(0, 8)}`);
  if (!fs.existsSync(folder)) for (const [rel, content] of Object.entries(files)) writeFile(path.join(folder, rel), content);
  return { folder, hash };
}

/** Name and description of each skill in a copy of the plugin, as Claude Code lists them. */
function listSkills(folder) {
  return listFiles(path.join(folder, 'skills')).filter((rel) => rel.endsWith('/SKILL.md')).map((rel) => {
    const [, head] = /^---\n([^]*?)\n---/.exec(fs.readFileSync(path.join(folder, 'skills', rel), 'utf8').replaceAll('\r\n', '\n')) ?? [];
    const field = (name) => new RegExp(`^${name}:\\s*(.*)$`, 'm').exec(head ?? '')?.[1].trim().replace(/^"(.*)"$/, '$1');
    return { name: field('name'), description: field('description') };
  });
}

const kitVersion = (folder) => readJson(path.join(folder, 'package.json')).version;

module.exports = { kitVersion, listSkills, placeKit, readKit };
