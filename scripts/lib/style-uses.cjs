'use strict';

// Finds the constants and functions of a file that it uses as a class or a style. What they hold is then as certain as if it stood
// in that place: `const card = { color: 'red' }` with `style={card}`.

/** How much of an expression is read for names, and how many signs a value may have. More is generated code. */
const MAX_LENGTH = 1000;
const MAX_STEPS = 1000;
/** How many blocks around a name are searched for its constant. */
const MAX_BLOCKS = 200;

/** An attribute that takes classes or styles. Vue has a colon before it. */
const PLACE = /(?<![\w$.-]|\b(?:const|let|var)\s{1,3})(:|v-bind:)?(class(?:Names?|:list)?|[a-z]\w{0,40}ClassNames?|style|styles|sx|css|[a-z]\w{0,40}Styles?)\s*=\s*(["{])/g;
const CLASS_CALL = /(?<![\w$.])(?:cn|cx|clsx|classNames|classnames|twMerge|twJoin)\s*\(/g;
const CONSTANT = /(?<![\w$.])(?:(?:const|let|var)\s+([\w$]+)\s*(?::(?:[^=;{}()]|\{[^{}]{0,200}\}){0,200})?=(?![=>])|function\s+([\w$]+)\s*(?:<[^<>()]{0,200}>)?\()/g;
/** A field or a method of a Vue component, which its template uses by name. */
const FIELD = /(?<![\w$.:@-])([\w$]+)(?:\s*:(?!:)|\s*\([^(){}]{0,200}\)\s*(?=\{))/g;
const TYPED = /\}\s*(?:as\s+const\s+)?(?:satisfies|as)\s[^;={}]{0,200}\bCSSProperties\b/g;
const NAME = /(?<![\w$]|(?<!\.\.)\.)(?:this\.)?([A-Za-z_$][\w$]*)((?:\??\.[\w$]+|\[[^[\]]{0,100}\])*)/g;

/** For each bracket that is closed, where. */
function findPartners(masked) {
  const partners = new Map();
  const open = [];
  for (const { 0: sign, index } of masked.matchAll(/[{}()[\]]/g)) {
    if ('{(['.includes(sign)) open.push(index);
    else if (open.length) partners.set(open.pop(), index);
  }
  return partners;
}

/** A function that gives the block in braces around a place, as {start, end, parent}, or null at the top of the file. */
function blockFinder(masked, partners) {
  const blocks = [];
  let parent = null;
  for (const { index: start } of masked.matchAll(/\{/g)) {
    const end = partners.get(start);
    if (end === undefined) continue;
    while (parent && parent.end < start) parent = parent.parent;
    parent = { start, end, parent };
    blocks.push(parent);
  }
  return (at) => {
    let [low, high] = [0, blocks.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (blocks[middle].start < at) low = middle + 1;
      else high = middle;
    }
    let block = blocks[low - 1] ?? null;
    while (block && block.end < at) block = block.parent;
    return block;
  };
}

/** Where the value that starts at `start` ends: a sign that closes it, or a line after which nothing goes on. */
function endOfValue(masked, partners, start) {
  const signs = /[{}()[\],;\n]/g;
  signs.lastIndex = start;
  let end = start;
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const match = signs.exec(masked);
    if (!match) return masked.length;
    end = match.index;
    if ('{(['.includes(match[0])) {
      if (!partners.has(end)) return end;
      signs.lastIndex = partners.get(end) + 1;
    } else {
      const goesOn = /[=(?:.&|+,>]\s*$/.test(masked.slice(Math.max(start - 1, end - 20), end))
        || /^\s*[?:.&|+)]/.test(masked.slice(end, end + 100));
      if (match[0] !== '\n' || !goesOn) return end;
    }
  }
  return end;
}

/** A template with only its code, which stays where it was. */
function onlyHoles(text) {
  let result = '';
  for (const { 1: hole, index } of text.matchAll(/\$\{([^{}]*)\}/g)) result = result.padEnd(index + 2) + hole;
  return result.padEnd(text.length);
}

/** The code without what its texts say, in the same length. The code in templates stays. */
const withoutTexts = (code) => code.replace(/`(?:\\[^]|[^`\\])*`/g, onlyHoles)
  .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (text) => `"${' '.repeat(text.length - 2)}"`);

/**
 * The names whose values an expression gives, as [{name, index}], without those that it only asks about, as in `isOpen && base`. A style counts only as a
 * whole: in `{ ...card, color: theme.ink }` that is `card`, and in `getStyle(theme)` it is `getStyle`.
 */
function namesIn(source, isStyle) {
  const code = withoutTexts(source.slice(0, MAX_LENGTH));
  const names = [];
  const open = [];
  let done = 0;
  for (const { 0: text, 1: name, index } of code.matchAll(new RegExp(`${NAME.source}|[{}()[\\]]`, 'g'))) {
    const between = code.slice(done, index);
    done = index + text.length;
    const isHidden = isStyle && open.includes(true);
    if (name) {
      const isAsked = /^\s*(?:&&|\?(?![.?])|[=!<>]=)/.test(code.slice(done, done + 20)) || /[=!]=\s*$/.test(between);
      const isSpread = /\.\.\.\s*$/.test(between);
      if (!isAsked && (!isHidden || (isSpread && open.indexOf(true) === open.length - 1))) names.push({ name, index });
    } else if ('{(['.includes(text)) open.push(text === '{' || (text === '(' && /[\w$\])]\s*$/.test(code.slice(Math.max(0, index - 20), index))));
    else open.pop();
  }
  return names;
}

/** The expressions in the places of the file that take a class or a style, as [{kind, code, at}]. */
function findPlaces(text, masked, partners) {
  const places = [];
  for (const { 0: match, 1: isBound, 2: name, 3: sign, index } of masked.matchAll(PLACE)) {
    const start = index + match.length;
    const end = sign === '{' ? partners.get(start - 1) : masked.indexOf('"', start);
    if (end === undefined || end < 0) continue;
    const code = text.slice(start, Math.min(end, start + MAX_LENGTH));
    // Svelte has its code between braces in a text.
    const parts = sign === '{' || isBound ? [{ code, at: start }]
      : [...code.matchAll(/\{([^{}]*)\}/g)].map(({ 1: part, index: from }) => ({ code: part, at: start + from + 1 }));
    let kind = name === 'style' ? 'plain' : 'themed';
    if (/^class|ClassNames?$/.test(name)) kind = 'class';
    places.push(...parts.map((part) => ({ kind, ...part })));
  }
  for (const { 0: match, index } of masked.matchAll(CLASS_CALL)) {
    const start = index + match.length;
    places.push({ kind: 'class', at: start, code: text.slice(start, Math.min(partners.get(start - 1) ?? start, start + MAX_LENGTH)) });
  }
  return places;
}

/** Where the file gives a value to each of its names, as a Map from name to [{start, isFunction, block}]. */
function findDefinitions(masked, isMarkup, blockAt) {
  const definitions = new Map();
  const add = (name, index, start, isFunction) => {
    if (!definitions.has(name)) definitions.set(name, []);
    definitions.get(name).push({ start, isFunction, block: blockAt(index) });
  };
  for (const { 0: match, 1: constant, 2: method, index } of masked.matchAll(CONSTANT)) {
    add(constant ?? method, index, index + match.length, Boolean(method));
  }
  if (isMarkup) for (const { 0: match, 1: name, index } of masked.matchAll(FIELD)) add(name, index, index + match.length, false);
  return definitions;
}

/**
 * A function that gives the definitions that a name can mean at a place, as {block, list}: those in the nearest block that has some. When no
 * block around the place has one, it is all of them, as for a "var" in an inner block, or for the fields of a Vue component.
 */
function scopeReader(definitions, isMarkup, blockAt) {
  const inBlocks = new Map();
  return (name, at) => {
    const all = definitions.get(name) ?? [];
    if (all.length < 2 || isMarkup) return { block: null, list: all };
    if (!inBlocks.has(name)) inBlocks.set(name, Map.groupBy(all, ({ block }) => block));
    const groups = inBlocks.get(name);
    let block = blockAt(at);
    for (let step = 0; block && step < MAX_BLOCKS && !groups.has(block); step += 1) block = block.parent;
    return groups.has(block) ? { block, list: groups.get(block) } : { block: undefined, list: all };
  };
}

/** Joins the parts of a text that overlap: [[start, end]] in their order. */
function joinParts(parts) {
  const joined = [];
  for (const [start, end] of parts.sort((a, b) => a[0] - b[0])) {
    if (joined.length && start <= joined.at(-1)[1]) joined.at(-1)[1] = Math.max(joined.at(-1)[1], end);
    else joined.push([start, end]);
  }
  return joined;
}

/**
 * The parts of a file whose texts end up in a class or a style, as lists of [start, end]: {class, plain, themed}. "themed" is a style
 * where a library may look a word up in a theme first. `masked` is the code without comments, with every text filled up.
 */
function findUses(text, masked, isMarkup) {
  const parts = { class: [], plain: [], themed: [] };
  const partners = findPartners(masked);
  // What has the type of a style is one, used or not.
  const starts = new Map([...partners].map(([start, end]) => [end, start]));
  for (const { index } of masked.matchAll(TYPED)) if (starts.has(index)) parts.plain.push([starts.get(index), index]);
  const queue = findPlaces(text, masked, partners);
  const blockAt = blockFinder(masked, partners);
  const meaningOf = scopeReader(findDefinitions(masked, isMarkup, blockAt), isMarkup, blockAt);
  const seen = new Set();
  for (const { kind, code, at } of queue) { // It grows: a constant can be made of others.
    for (const { name, index } of namesIn(code, kind !== 'class')) {
      const { block, list } = meaningOf(name, at + index);
      const key = `${kind} ${name} ${block === undefined ? 'all' : block?.start}`;
      if (seen.has(key)) continue;
      seen.add(key);
      let done = 0;
      for (const { start, isFunction } of list) {
        if (start < done) continue; // A part of the one before.
        const from = isFunction ? masked.indexOf('{', partners.get(start - 1) ?? masked.length) : start;
        if (from < 0) continue;
        const end = isFunction ? partners.get(from) ?? from : endOfValue(masked, partners, from);
        done = end;
        parts[kind].push([from, end]);
        queue.push({ kind, at: from, code: text.slice(from, Math.min(end, from + MAX_LENGTH)) });
      }
    }
  }
  return { class: joinParts(parts.class), plain: joinParts(parts.plain), themed: joinParts(parts.themed) };
}

module.exports = { findUses };
