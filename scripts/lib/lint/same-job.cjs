'use strict';

const path = require('node:path');
const { sourceFiles } = require('../existing-tokens.cjs');
const { DESIGNED } = require('../gates.cjs');
const { matchGlob } = require('../paths.cjs');
const { isOffPage, isTestFile, maskCode } = require('../style-source.cjs');
const { cleanText } = require('../text.cjs');

/** The types of work in which a second component is a question. In a repair nobody chooses components. */
const ASKED = [...DESIGNED, 'unknown', 'project'];
const UI_FILE = /\.(?:tsx|jsx|js|vue|svelte|astro)$/i;
const MAX_NAMED = 3;

/**
 * What a component can be: the last word of its name, and the element or role that one has that builds it itself. Without such an element it
 * is made of another component, or it only has the name. With `isPlain`, only names without a purpose count: a SearchInput and a PhoneInput,
 * or a BackButton and a SendButton, are different things for good reasons, two files with a Button are not.
 */
const JOBS = [
  { job: 'table', name: /^(?:table|datatable|(?:data )grid)$/, tag: 'table', role: /^(?:grid|table|treegrid)$/ },
  { job: 'dialog', name: /^(?:dialog|modal)$/, tag: 'dialog', role: /^(?:alert)?dialog$/ },
  { job: 'button', name: /^button$/, tag: 'button', role: /^button$/, isPlain: true },
  { job: 'select', name: /^(?:select|dropdown|combobox)$/, tag: 'select', role: /^(?:listbox|combobox)$/ },
  { job: 'row of tabs', name: /^(?:tabs|tab bar)$/, role: /^tablist$/ },
  { job: 'field', name: /^(?:input|text field|text input)$/, tag: 'input', role: /^textbox$/, isPlain: true },
  { job: 'switch', name: /^(?:switch|toggle)$/, role: /^switch$/ },
  { job: 'checkbox', name: /^checkbox$/, role: /^checkbox$/ },
];
/** Words at the end that say nothing about the job. */
const EMPTY_WORD = /^(?:view|component|base|new|v?\d+)$/;
/** Words before the job that only say how it looks, or that all can use it. */
const PLAIN_WORD = /^(?:data|base|common|shared|app|ui|simple|generic|custom|main|primary|filled|styled|basic|form)$/;
/** Words for a choice of several things, or with a search. Beside a plain choice that is another job. */
const RICHER = /^(?:multi|combo)/;
/** Something else than the component that people work with. */
const OTHER_WORD = /^(?:skeleton|loading|loader|placeholder|page|screen|story|stories|test|mock|fixture|example|demo|sample|preview|print|pdf|email|mail|legacy|deprecated|old|icon|native|context|provider)$/;
/** How far a role can be from the start of its element. */
const MAX_ELEMENT = 2000;
const ROLE = /\brole\s*=\s*(?:\{\s*)?["']([\w-]+)["']/g;

const normalize = (file) => path.posix.normalize(file.trim().replaceAll('\\', '/'));
const textsOf = (value) => (Array.isArray(value) ? value.filter((one) => typeof one === 'string' && one.trim()) : []);
/** "OrdersTable" and "orders-table" as words. */
const wordsOf = (name) => name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').toLowerCase().split(/[^a-z\d]+/).filter(Boolean);

/** The name of the component in a file: that of the folder for an index file. */
function nameOf(file) {
  const { name, dir } = path.posix.parse(file);
  return /^index$/i.test(name) ? path.posix.basename(dir) : name;
}

/** The job that a name says, or null. */
function jobOf(name) {
  // A LabelWithTooltip is a label.
  const words = wordsOf(name).join(' ').split(' with ')[0].split(' ');
  if (words.some((word) => OTHER_WORD.test(word))) return null;
  while (words.length > 1 && EMPTY_WORD.test(words.at(-1))) words.pop();
  const [last, two] = [words.at(-1) ?? '', words.slice(-2).join(' ')];
  return JOBS.find((one) => one.name.test(last) || one.name.test(two)) ?? null;
}

/** Whether the name says only the job, as DataTable and Button do. */
const isPlain = (file, job) => wordsOf(nameOf(file)).filter((word) => !job.name.test(word) && !EMPTY_WORD.test(word)).every((word) => PLAIN_WORD.test(word));
const richnessOf = (file) => [...new Set(wordsOf(nameOf(file)).flatMap((word) => RICHER.exec(word) ?? []))].sort().join();

/** The job in the title of a design component: "Orders table: what was bought" and "Table with sorting" are tables. */
const jobOfTitle = (title) => jobOf(title.split(/[:(,.;]|\s(?:with|of|for|in|on|by|from|to|and|that)\s/i)[0]);

// ---- What a component is

/** Whether the code builds the thing itself, with its own element or role. A role that goes to another component builds nothing. */
function builds({ tag, role }, text) {
  const masked = maskCode(text);
  if (tag && new RegExp(`(?:<|\\bstyled\\.)${tag}(?![\\w-])`).test(masked)) return true;
  return [...text.matchAll(ROLE)].some(({ 1: name, index }) => role.test(name)
    && /^[a-z]/.test([...masked.slice(Math.max(0, index - MAX_ELEMENT), index).matchAll(/<([A-Za-z][\w.-]*)/g)].at(-1)?.[1] ?? ''));
}

/** Whether the code uses this component: it imports its file or has it as an element. */
function uses(text, file) {
  const name = nameOf(file);
  const words = wordsOf(name);
  const tags = [name, words.map((word) => word[0].toUpperCase() + word.slice(1)).join(''), words.join('-')].filter((tag) => tag.includes('-') || /^[A-Z]/.test(tag));
  if (tags.some((tag) => new RegExp(`<${tag.replace(/[^\w-]/g, '\\$&')}(?![\\w-])`).test(text))) return true;
  return [...text.matchAll(/(?:\bfrom|\bimport|\brequire\(|\bimport\()\s*["']([^"'\n]{1,300})["']/g)]
    .some(([, from]) => nameOf(from.replace(/\.(?:tsx?|jsx?|vue|svelte|astro)$/i, '.x').replace(/(?<!\.x)$/, '.x')) === name);
}

/** A component in this file, or null when its name says no job, or when it builds nothing itself. Without code yet, the name counts. */
function componentIn(file, readText, node = null) {
  const job = UI_FILE.test(file) && !isTestFile(file) ? jobOf(nameOf(file)) : null;
  if (!job || (job.isPlain && !isPlain(file, job))) return null;
  const text = readText(file) ?? '';
  if (text.trim() && (isOffPage(file, text) || /@deprecated\b/.test(text) || !builds(job, text))) return null;
  return { node, file, text, job };
}

/** The components of a node. A design component can name its file in `exists`. */
function componentsOf(node, readText) {
  const files = node.kind === 'PCMP' ? textsOf(node.data.files) : textsOf([node.data.exists]);
  if (files.length) return files.flatMap((file) => componentIn(normalize(file), readText, node) ?? []);
  const job = node.kind === 'CMP' ? jobOfTitle(node.data.title) : null;
  return job ? [{ node, file: null, text: '', job }] : [];
}

// ---- Two components

/** The nodes that a node is made of or stands on. */
function depsOf(node, nodes) {
  const found = new Set([node.id]);
  for (const id of found) for (const dep of nodes.get(id)?.deps ?? []) found.add(dep);
  return found;
}

/** Whether the contract of one names the other. */
function names({ node }, other) {
  const listed = textsOf(node?.data.contract?.reuses).map(normalize);
  return listed.some((one) => one === other.file || one === other.node?.id || (other.file && one === nameOf(other.file)));
}

/** A function that says whether code in one file can use another: from its own package, or from one that it lists. */
function packageReader(readText) {
  const known = new Map();
  const packageOf = (folder) => {
    if (!known.has(folder)) {
      const text = readText(folder === '.' ? 'package.json' : `${folder}/package.json`);
      let data = null;
      try {
        data = text === null ? null : JSON.parse(text);
      } catch { /* A broken file still marks a package. */ }
      known.set(folder, text !== null || folder === '.' ? { folder, data } : packageOf(path.posix.dirname(folder)));
    }
    return known.get(folder);
  };
  return (from, to) => {
    const [own, other] = [from, to].map((file) => packageOf(path.posix.dirname(file)));
    if (own === other) return true;
    return ['dependencies', 'devDependencies', 'peerDependencies'].some((field) => Object.hasOwn(own.data?.[field] ?? {}, other.data?.name ?? ''));
  };
}

const label = ({ node, file }) => (file ? `${node?.kind === 'CMP' ? `${node.id} in ` : ''}${cleanText(file, 200)}` : node.id);
/** The plain ones first: they are there to be used by all. */
const rank = ({ file, job }) => (file && isPlain(file, job) ? 0 : 1);

/**
 * Two components that seem to do the same job: their names say so, each builds the thing itself, and none uses the other. It is always a note,
 * because only a person knows whether there is a reason for two.
 */
function check({ root, slug, changeType, nodes, config, readText }) {
  if (!ASKED.includes(changeType)) return [];
  const scope = slug === 'project' ? 'project' : 'feature';
  const all = [...nodes.values()].filter(({ kind }) => ['CMP', 'PCMP'].includes(kind));
  // The design of a component is no second one.
  const built = new Set(all.filter(({ kind }) => kind === 'PCMP').flatMap(({ deps }) => deps));
  const listed = all.filter(({ id }) => !built.has(id)).flatMap((node) => componentsOf(node, readText));
  const own = listed.filter(({ node }) => node.scope === scope);
  if (!own.length) return [];

  const isExcluded = (file) => config.ui.exclude.some((glob) => matchGlob(file, glob));
  const jobs = new Set(own.map(({ job }) => job));
  const files = [...sourceFiles(root, () => {}, (file) => UI_FILE.test(file) && jobs.has(jobOf(nameOf(file))))].filter((file) => !isExcluded(file));
  const seen = new Set(listed.map(({ file }) => file));
  const inCode = files.filter((file) => !seen.has(file)).flatMap((file) => componentIn(file, readText) ?? []).filter(({ text }) => text.trim());
  const others = [...listed, ...inCode].sort((a, b) => rank(a) - rank(b));
  const canUse = packageReader(readText);

  const isRelated = (a, b) => {
    if (a.node && a.node === b.node) return true;
    if (a.file && b.file && (a.file === b.file || !canUse(a.file, b.file) || uses(a.text, b.file) || uses(b.text, a.file)
      || richnessOf(a.file) !== richnessOf(b.file))) return true;
    if (names(a, b) || names(b, a)) return true;
    return Boolean(a.node && b.node) && (depsOf(a.node, nodes).has(b.node.id) || depsOf(b.node, nodes).has(a.node.id));
  };
  const done = new Set();
  return own.flatMap((one) => {
    done.add(one);
    const same = others.filter((other) => other.job === one.job && !done.has(other) && !isRelated(one, other));
    if (!same.length) return [];
    same.forEach((other) => done.add(other));
    const more = same.length > MAX_NAMED ? ` and ${same.length - MAX_NAMED} more` : '';
    return [{
      id: one.node.id, file: one.file ?? one.node.file, severity: 'note',
      message: `seems to do the same job as ${same.slice(0, MAX_NAMED).map(label).join(', ')}${more}: each builds a ${one.job.job} of its own. `
        + 'Which one stays? Build one from the other, and name its file in "reuses" of the contract. If both have a reason, ask a person and name it there too',
    }];
  });
}

module.exports = { rule: 'same-job', check };
