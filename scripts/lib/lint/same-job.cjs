'use strict';

const path = require('node:path');
const { isWritten, listFiles } = require('../existing-tokens.cjs');
const { DESIGNED } = require('../gates.cjs');
const { matchGlob } = require('../paths.cjs');
const { isOffPage, isTestFile, maskCode } = require('../style-source.cjs');
const { cleanText } = require('../text.cjs');

/** The types of work in which a second component is a question. In a repair nobody chooses components. */
const ASKED = [...DESIGNED, 'unknown', 'project'];
const UI_FILE = /\.(?:tsx|jsx|js|vue|svelte|astro)$/i;
const MAX_NAMED = 3;
/** So many files that each write a table are worth a shared one. */
const MANY = 3;

/**
 * What a component can be: the last word of its name, and the element or role that one has that builds it itself. Without such an element it
 * is made of another component, or it only has the name. With `isElement`, the element is enough, whatever the name says. With `isPlain`,
 * only names without a purpose count: a SearchInput and a PhoneInput, or a BackButton and a SendButton, are different things for good
 * reasons, two files with a Button are not.
 */
const JOBS = [
  { job: 'table', isElement: true, name: /^(?:table|datatable|(?:data )grid)$/, tag: 'table', role: /^(?:grid|table|treegrid)$/ },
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
const PLAIN_WORD = /^(?:v|data|base|common|shared|app|ui|simple|generic|custom|main|primary|filled|styled|basic|form)$/;
/** Words for a choice of several things, or with a search. Beside a plain choice that is another job. */
const RICHER = /^(?:multi|combo)/;
/** Something else than the component that people work with. */
const OTHER_WORD = /^(?:skeleton|loading|loader|placeholder|story|stories|test|mock|fixture|example|demo|sample|preview|print|pdf|legacy|deprecated|old|icon|native|context|provider)$/;
/** The same, only as the last word: a page holds components, an OrderEmail is no part of the app, and an EmailList is one. */
const OTHER_END = /^(?:page|screen|email|mail)$/;
const isOther = (words) => words.some((word) => OTHER_WORD.test(word)) || OTHER_END.test(words.at(-1));
/** What a table is made of. */
const TABLE_PART = /^(?:row|cell)s?$/;
/** What has to write a table of its own: a calendar, and what shows the text of somebody else. */
const OTHER_TABLE = /\b(?:calendar|date ?picker|day ?picker|markdown|mdx)\b/;
/** A component that nobody should use any more, by a comment before it or at the start of the file. Not a property of it. */
const DEPRECATED = /@deprecated\b(?:(?!\*\/)[^]){0,1000}?\*\/\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|const|class)\b/;
const isDeprecated = (text) => /@deprecated\b/.test(text.slice(0, 300).split(/\b(?:interface|type|props|const|function)\b/)[0]) || DEPRECATED.test(text);
/** Files that can hold a shared table without its name. */
const MIXED_FILE = /(?:^|\/)(?:index|ui|components?|shared|common|elements|primitives|tables?)\.\w+$/i;
/** How far a role can be from the start of its element. */
const MAX_ELEMENT = 2000;
/** How far its role can be. */
const MAX_TAG = 300;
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
  if (isOther(words)) return null;
  while (words.length > 1 && EMPTY_WORD.test(words.at(-1))) words.pop();
  const [last, two] = [words.at(-1) ?? '', words.slice(-2).join(' ')];
  return JOBS.find((one) => one.name.test(last) || one.name.test(two)) ?? null;
}

/** Whether the name says only the job, as DataTable and Button do. */
const isPlain = (name, job) => jobOf(name) === job && wordsOf(name).filter((word) => !job.name.test(word) && !EMPTY_WORD.test(word)).every((word) => PLAIN_WORD.test(word));
const richnessOf = (file) => [...new Set(wordsOf(nameOf(file)).flatMap((word) => RICHER.exec(word) ?? []))].sort().join();

/** The title of a design component without what follows: "Orders table: what was bought" and "Table with sorting" are tables. */
const titleOf = ({ data }) => data.title.split(/[:(,.;]|\s(?:with|of|for|in|on|by|from|to|and|that)\s/i)[0];

// ---- What a component is

/** Whether the code builds the thing itself, with its own element or role. A role that goes to another component builds nothing. */
function builds({ tag, role }, text, masked = maskCode(text)) {
  // A table that only puts things beside each other is none.
  if (tag && [...masked.matchAll(new RegExp(`<${tag}(?=[\\s/>]|$)|\\bstyled\\.${tag}(?![\\w-])`, 'g'))]
    .some(({ index }) => !/^[^<]*\brole\s*=\s*(?:\{\s*)?["'](?:presentation|none)["']/.test(text.slice(index + 1, index + MAX_TAG)))) return true;
  return [...text.matchAll(ROLE)].some(({ 1: name, index }) => role.test(name)
    && /^[a-z]/.test([...masked.slice(Math.max(0, index - MAX_ELEMENT), index).matchAll(/<([A-Za-z][\w.-]*)/g)].at(-1)?.[1] ?? ''));
}

const withoutKind = (from) => from.replace(/\.(?:tsx?|jsx?|vue|svelte|astro)$/i, '');
/** What a file imports, as [{names, from}]. A type is nothing that people see. */
function importsOf(text) {
  const found = [...text.matchAll(/(?:\b(?:import|export)\s+(?!type\b)([^;"'`]{0,1000}?)\bfrom|\bimport|\b(?:require|import)\()\s*["']([^"'\n]{1,300})["']/g)]
    .map(([, names = '', from]) => ({ names, from: nameOf(`${withoutKind(from)}.x`) }));
  return found.filter(({ names }) => !/^\s*\{\s*type\s[^,{}]*(?:,\s*type\s[^,{}]*)*,?\s*\}\s*$/.test(names));
}

/** Whether a component uses another: it has it as an element, or its file imports it. */
function uses(one, other) {
  const names = [other.name, other.isFile ? nameOf(other.file) : other.name];
  const tags = names.flatMap((name) => {
    const words = wordsOf(name);
    return [name, words.map((word) => word[0].toUpperCase() + word.slice(1)).join(''), words.join('-')];
  }).filter((tag) => tag.includes('-') || /^[A-Z]/.test(tag));
  if (tags.some((tag) => new RegExp(`(?<![\\w$])<${tag.replace(/[^\w-]/g, '\\$&')}(?![\\w-])`).test(one.text))) return true;
  if (one.file === other.file) return false;
  one.imports ??= importsOf(one.fileText);
  return one.imports.some(({ names: list, from }) => (from === nameOf(other.file) && (other.isFile || new RegExp(`\\b${other.name}\\b`).test(list)))
    || tags.some((tag) => new RegExp(`(?<![\\w-])${tag}\\s+as\\b`).test(list)));
}

/** The components that a file declares, as [{name, text, masked}]. */
function partsOf(text, masked) {
  const starts = [...masked.matchAll(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:(?:function|const|let|var|class)\s+([\w$]+)|(?:export|import|type|interface)\b)/gm)];
  return starts.flatMap(({ 1: name, index }, i) => {
    const end = starts[i + 1]?.index ?? text.length;
    return /^[A-Z]/.test(name ?? '') ? [{ name, text: text.slice(index, end), masked: masked.slice(index, end) }] : [];
  });
}

/** Whether other files can use a component that this one declares. */
const isExported = (name, text) => new RegExp(`\\bexport\\s+(?:default\\s+)?(?:(?:async\\s+)?(?:function|const|let|var|class)\\s+)?(?:${name}\\b|\\{[^{}]*\\b${name}\\b)`).test(text);

/** A table that is made with that of a library or of another file. */
const HAS_TABLE = /<(?:\w+\.)*\w*(?:Table|Grid)\b/;

/**
 * The tables in a file: each component that writes one, and a shared one that is made with another. When the only one has a name such as
 * "Frame", that of the file counts.
 */
function tablesIn(file, text, node, job) {
  const words = wordsOf(nameOf(file));
  const isNoTable = (list) => list.some((word) => OTHER_WORD.test(word)) || TABLE_PART.test(list.at(-1)) || /^e?mail$/.test(list.at(-1)) || OTHER_TABLE.test(list.join(' '));
  if (isNoTable(words) || !/table|grid/i.test(text)) return [];
  const masked = maskCode(text);
  const parts = partsOf(text, masked);
  const make = ({ name, text: own, isFile = false }, isBuilt) => ({ node, file, fileText: text, text: own, job, name, isFile, isBuilt, isNamed: jobOf(name) === job, isPlain: isPlain(name, job) && (isFile || isExported(name, text)) });
  const whole = { name: nameOf(file), text, masked, isFile: true };
  // A calendar or a picker can be a grid too, so that a role counts only with the name.
  const isOwn = (part) => builds(jobOf(part.name) === job || jobOf(whole.name) === job ? job : { tag: job.tag, role: /^table$/ }, part.text, part.masked);
  if (isOwn(whole)) {
    const own = parts.filter(isOwn);
    const [first, second] = own;
    // One component is the file, unless only its name says what it is.
    if (!first || (!second && (jobOf(first.name) !== job || jobOf(whole.name) === job))) {
      // The DataTable in the file can be made of that one.
      const isShared = parts.some(({ name }) => isPlain(name, job) && isExported(name, text));
      return [{ ...make(whole, true), ...(isShared && { isPlain: true }) }];
    }
    return own.filter(({ name }) => !isNoTable(wordsOf(name))).map((part) => make(part, true));
  }
  if (isPlain(whole.name, job) && HAS_TABLE.test(masked)) return [make(whole, false)];
  return parts.filter((part) => isPlain(part.name, job) && HAS_TABLE.test(part.masked)).map((part) => make(part, false));
}

/** The components in this file that have a job, by its name or by what it writes. Without code yet, the name counts. */
function componentsIn(file, readText, node = null) {
  if (!UI_FILE.test(file) || isTestFile(file)) return [];
  const name = nameOf(file);
  const job = jobOf(name);
  const text = readText(file) ?? '';
  const one = { node, file, fileText: text, text, job, name, isFile: true, isBuilt: true, isNamed: true, isPlain: Boolean(job) && isPlain(name, job) };
  if (!text.trim()) return job && !(job.isPlain && !one.isPlain) ? [one] : [];
  if (isOffPage(file, text) || isDeprecated(text)) return [];
  const tables = JOBS.filter(({ isElement }) => isElement).flatMap((element) => tablesIn(file, text, node, element));
  return job && !job.isElement && !(job.isPlain && !one.isPlain) && builds(job, text) ? [...tables, one] : tables;
}

/** The components of a node. A design component can name its file in `exists`. */
function componentsOf(node, readText) {
  const files = node.kind === 'PCMP' ? textsOf(node.data.files) : textsOf([node.data.exists]);
  if (files.length) return files.flatMap((file) => componentsIn(normalize(file), readText, node));
  const title = titleOf(node);
  const job = node.kind === 'CMP' ? jobOf(title) : null;
  return job ? [{ node, file: null, fileText: '', text: '', job, name: title, isFile: true, isBuilt: true, isNamed: true, isPlain: isPlain(title, job) }] : [];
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

/** A name for messages. A file with several components says which one. */
function label({ node, file, name, isFile }) {
  if (!file) return node.id;
  const place = `${node?.kind === 'CMP' ? `${node.id} in ` : ''}${cleanText(file, 200)}`;
  return isFile ? place : `${name} in ${place}`;
}
const listOf = (texts, limit = MAX_NAMED) => `${texts.slice(0, limit).join(', ')}${texts.length > limit ? ` and ${texts.length - limit} more` : ''}`;
const unique = (list) => [...new Set(list)];

const ADVICE = 'If both have a reason, ask a person and name it there too';
const note = ({ node, file }, message) => ({ id: node.id, file: file ?? node.file, severity: 'note', message });

/** One note for components of the same job: their names say so, each builds the thing itself, and none uses the other. */
function pairProblems(own, others, isRelated) {
  const done = new Set();
  return own.flatMap((one) => {
    done.add(one);
    const same = others.filter((other) => other.job === one.job && !done.has(other) && !isRelated(one, other));
    if (!same.length) return [];
    same.forEach((other) => done.add(other));
    return [note(one, `seems to do the same job as ${listOf(same.map(label))}: each builds a ${one.job.job} of its own. `
      + `Which one stays? Build one from the other, and name its file in "reuses" of the contract. ${ADVICE}`)];
  });
}

/** A note for each file that writes the element itself, although the project has a component for it, whatever the name of the file is. */
function elementProblems(own, shared, isRelated) {
  const files = Map.groupBy(own, ({ node, file }) => file ?? node.id);
  return [...files.values()].flatMap((list) => {
    // Who uses one of several shared ones has chosen.
    const alone = list.filter((one) => !shared.some((other) => isRelated(one, other)));
    if (!alone.length) return [];
    const [{ job, fileText }] = alone;
    const names = alone.filter(({ isFile }) => !isFile).map(({ name }) => name);
    return [note(alone[0], `${fileText ? 'writes' : 'plans'} a ${job.job} of its own${names.length ? ` (${listOf(names)})` : ''}, and the project has ${listOf(shared.map(label))}. `
      + `Which one stays? Extend the shared one and use it here, and name its file in "reuses" of the contract. ${ADVICE}`)];
  });
}

/** The parts of a table that a file uses, such as `<SortableHead>`. */
const tableParts = ({ fileText }) => new Set([...fileText.matchAll(/<([A-Z][\w.]*)/g)].map(([, name]) => name)
  .filter((name) => wordsOf(name).some((word) => /^(?:table|rows?|cells?|columns?|head|header)$/.test(word))));

/** One note for many files that each write the element, when the project has no shared component for it. No feature has to list the `older` ones. */
function manyProblem(list, older = []) {
  const [files, others] = [list, older].map((group) => unique(group.map(({ file }) => cleanText(file, 200))));
  if (files.length + others.length < MANY) return [];
  const [first, ...rest] = [...list, ...older].map(tableParts);
  if ([...first].some((name) => rest.every((parts) => parts.has(name)))) return [];
  const { job } = list[0].job;
  const advice = 'Build one shared component from them, so that the next one looks and works like the first, and name its file in "reuses" of each contract';
  return [{
    id: null, file: null, severity: 'note',
    message: others.length
      ? `${listOf(files, 6)} ${files.length > 1 ? `each write a ${job} of their own` : `writes a ${job} of its own`}, and so do other files of the project, such as ${listOf(others)}. `
        + `No file has a name for a shared one, such as DataTable. ${advice}. If there is one under another name, use it and name it there`
      : `${files.length} files each write a ${job} of their own: ${listOf(files, 6)}. ${advice}`,
  }];
}

/**
 * The first files of the project that write the element too and that no node lists, as components: enough to name them, and never more than
 * MAX_NAMED, so that a large project is not read as a whole. Null when one of `own` uses one of them, or is used there: then it has chosen.
 */
function findOlder(own, files, { read, isRelated, canUse }) {
  // What it uses can come through an index file, so that only the element has the name.
  const hints = new Set(own.flatMap((one) => [...importsOf(one.fileText).map(({ from }) => from), ...textsOf(one.node.data.contract?.reuses).map(nameOf),
    ...[...one.fileText.matchAll(/<([A-Z]\w*)/g)].map(([, name]) => name)]));
  const isHinted = (file) => hints.has(nameOf(file));
  const found = [];
  for (const file of [...files.filter(isHinted), ...files.filter((one) => !isHinted(one))]) {
    if (!own.some((one) => canUse(one.file, file))) continue;
    const [one] = read(file).filter(({ job, isBuilt, fileText }) => job === own[0].job && isBuilt && fileText.trim());
    if (!one) continue;
    if (own.some((mine) => canUse(mine.file, file) && isRelated(mine, one))) return null;
    if (!found.some((other) => isRelated(other, one))) found.push(one);
    if (found.length === MAX_NAMED) break;
  }
  return found;
}

/**
 * Two components that seem to do the same job. It is always a note, because only a person knows whether there is a reason for two.
 */
function check({ root, slug, changeType, nodes, config, readText, listFiles: list = () => listFiles(root) }) {
  if (!ASKED.includes(changeType)) return [];
  const scope = slug === 'project' ? 'project' : 'feature';
  const all = [...nodes.values()].filter(({ kind }) => ['CMP', 'PCMP'].includes(kind));
  // The design of a component is no second one.
  const built = new Set(all.filter(({ kind }) => kind === 'PCMP').flatMap(({ deps }) => deps));
  const isExcluded = (file) => config.ui.exclude.some((glob) => matchGlob(file, glob));
  const listed = all.filter(({ id }) => !built.has(id)).flatMap((node) => componentsOf(node, readText)).filter(({ file }) => !file || !isExcluded(file));
  const own = listed.filter(({ node, isBuilt }) => node.scope === scope && isBuilt);
  if (!own.length) return [];

  const jobs = new Set(own.map(({ job }) => job));
  const seen = new Set(listed.map(({ file }) => file));
  const unlisted = list().filter(({ file, reason }) => !reason && UI_FILE.test(file) && !seen.has(file) && !isExcluded(file)).map(({ file }) => file);
  const inCode = unlisted.filter((file) => (jobs.has(jobOf(nameOf(file))) || (MIXED_FILE.test(file) && [...jobs].some(({ isElement }) => isElement))))
    .flatMap((file) => componentsIn(file, readText)).filter(({ text, job }) => text.trim() && jobs.has(job));
  // The plain ones first: they are there to be used by all.
  const everything = [...listed, ...inCode].sort((a, b) => (a.file && a.isPlain ? 0 : 1) - (b.file && b.isPlain ? 0 : 1));
  const canUse = packageReader(readText);

  const isRelated = (a, b) => {
    if (a === b || (a.file && a.file === b.file && (a.name === b.name || !a.job.isElement))) return true;
    if (a.node && a.node === b.node && !(a.fileText && b.fileText && a.job.isElement)) return true;
    if (a.file && b.file && (!canUse(a.file, b.file) || uses(a, b) || uses(b, a) || (!a.job.isElement && richnessOf(a.file) !== richnessOf(b.file)))) return true;
    if (names(a, b) || names(b, a)) return true;
    return Boolean(a.node && b.node) && !(a.fileText && b.fileText) && (depsOf(a.node, nodes).has(b.node.id) || depsOf(b.node, nodes).has(a.node.id));
  };

  const problems = pairProblems(own.filter(({ job }) => !job.isElement), everything, isRelated);
  for (const job of JOBS.filter((one) => one.isElement && jobs.has(one))) {
    const [mine, others] = [own, everything].map((group) => group.filter((one) => one.job === job));
    const shared = others.filter(({ isPlain: isShared }) => isShared);
    const canReach = (one) => shared.filter((other) => !one.file || !other.file || canUse(one.file, other.file));
    const [beside, alone] = [mine.filter((one) => !one.isPlain && canReach(one).length), mine.filter((one) => one.isPlain || !canReach(one).length)];
    problems.push(...[...Map.groupBy(beside, (one) => canReach(one).map(({ file, name }) => `${file} ${name}`).join())].flatMap(([, group]) => elementProblems(group, canReach(group[0]), isRelated)));
    // Many of them, and no shared one.
    const writing = others.filter((one) => one.node && one.fileText && one.isBuilt && !canReach(one).length);
    const apart = writing.filter((one) => !writing.some((other) => other.file !== one.file && isRelated(one, other)));
    const isEnough = new Set(apart.map(({ file }) => file)).size >= MANY;
    const news = apart.filter((one) => mine.includes(one));
    // A bundle is no component, and to look through a large one takes long.
    const readWritten = (file) => { const text = readText(file); return text !== null && isWritten(text) ? text : null; };
    const older = isEnough || !news.length ? [] : findOlder(news, unlisted, { read: (file) => componentsIn(file, readWritten), isRelated, canUse });
    const many = older ? manyProblem(apart, older) : [];
    problems.push(...many);
    const rest = alone.filter((one) => one.isNamed && !(many.length && one.fileText && !one.isPlain));
    problems.push(...pairProblems(rest, others.filter((one) => one.isNamed && one.isBuilt && !beside.includes(one)), isRelated));
  }
  return problems;
}

module.exports = { rule: 'same-job', check };
