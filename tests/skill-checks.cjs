'use strict';

// What every skill has to meet, as docs/skill-standard.md describes it. Each function returns a list of
// problems, so that the tests can use it on the skills of the plugin and on small bad examples.
const fs = require('node:fs');
const path = require('node:path');

const MAX_DESCRIPTION = 200;
const MAX_WORDS = 900;
/** The entry skill also has to say which skill comes when. */
const MAX_ENTRY_WORDS = 1000;
const ENTRY_SKILL = 'skills/orchestration/using-ux-superpowers/SKILL.md';
/** The sections of a skill of the modules ux and frontend, in this order. The entry skill has its own. */
const HEADINGS = ['Needs', 'Do', 'Write', 'Done when', 'Stop when'];

/** A code block: its language and its text. */
const FENCE = /^ *```([^\n]*)\n(.*?)^ *```$/gms;

/** `file` is relative to the root, with forward slashes. A checkout on Windows may have CRLF line endings. */
const read = (root, file) => fs.readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n');

const countWords = (text) => text.split(/\s+/).filter(Boolean).length;

/** The headings of one level, such as "##", without those inside code blocks. */
const titles = (text, level) =>
  [...text.replace(FENCE, '').matchAll(new RegExp(`^${level} (.+)$`, 'gm'))].map(([, title]) => title.trim());

/** The headings, in the form that links use. */
const headingsOf = (root, file) => titles(read(root, file), '#+')
  .map((title) => title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replaceAll(' ', '-'));

/** The one-line fields between the two --- lines at the top, and the lines that cannot be read. */
function readFrontmatter(text) {
  const [, block] = /^---\n(.*?)\n---\n/s.exec(text) ?? [];
  if (block === undefined) return { fields: {}, problems: ['has no frontmatter'] };
  const lines = block.split('\n').map((line) => ({
    line,
    // YAML reads a second ": " as another field, unless the value is in quotes.
    found: /^([\w-]+): (?:"([^"\\]+)"|(?!["'])((?:(?!: | #).)+))$/.exec(line),
  }));
  return {
    fields: Object.fromEntries(lines.flatMap(({ found }) => (found ? [[found[1], found[2] ?? found[3]]] : []))),
    problems: lines.filter(({ found }) => !found).map(({ line }) => `cannot read "${line}"`),
  };
}

/** What is wrong with where a skill is, with its SKILL.md and with its example, apart from links. */
function skillProblems(root, file, catalog) {
  const text = read(root, file);
  const { fields: { name, description }, problems } = readFrontmatter(text);
  const [, module, folder] = /^skills\/([^/]+)\/([^/]+)\/SKILL\.md$/.exec(file) ?? [];
  if (!module) problems.push('is not in skills/<module>/<name>/SKILL.md');
  const entry = catalog.find((skill) => skill.name === folder);
  if (module && !entry) problems.push(`${folder} is not in the catalog`);
  if (entry && entry.module !== module) problems.push(`belongs to the module ${entry.module}`);
  if (folder && name !== folder) problems.push(`the name is "${name}", but the folder is "${folder}"`);

  if (!description) problems.push('has no description');
  else if (description.length > MAX_DESCRIPTION) problems.push(`the description has ${description.length} characters`);
  const words = countWords(text);
  if (words > (file === ENTRY_SKILL ? MAX_ENTRY_WORDS : MAX_WORDS)) problems.push(`has ${words} words`);

  const sections = titles(text, '##');
  if (module !== 'orchestration' && sections.join() !== HEADINGS.join()) {
    problems.push(`the headings are ${sections.join(', ') || 'missing'}, not ${HEADINGS.join(', ')}`);
  }
  const example = 'references/example.md';
  if (module !== 'orchestration' && !fs.existsSync(path.join(root, path.posix.dirname(file), example))) {
    problems.push(`has no ${example}`);
  }
  return problems.map((problem) => `${file}: ${problem}`);
}

/** The links of a Markdown file that lead to no file or, with a #, to no heading in it. */
function linkProblems(root, file) {
  const targets = [...read(root, file).matchAll(/\]\(([^)\s]+)\)/g)].map(([, target]) => target);
  const isBroken = (target) => {
    if (/^[a-z]+:/i.test(target)) return false;
    const [name, heading] = target.split('#');
    const linked = name ? path.posix.join(path.posix.dirname(file), name) : file;
    if (!fs.existsSync(path.join(root, linked))) return true;
    return Boolean(heading) && !headingsOf(root, linked).includes(heading);
  };
  return targets.filter(isBroken).map((target) => `${file} links to ${target}`);
}

module.exports = {
  ENTRY_SKILL, FENCE, HEADINGS, MAX_DESCRIPTION, MAX_ENTRY_WORDS, MAX_WORDS, countWords, linkProblems, read, readFrontmatter, skillProblems, titles,
};
