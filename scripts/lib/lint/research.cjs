'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { resolveProjectFile } = require('../artifacts.cjs');
const { DESIGNED } = require('../gates.cjs');
const { samePath } = require('../paths.cjs');

/** The classes of a finding. Only an assumption can stand without a source. */
const CLASSES = ['observed', 'supplied', 'assumed', 'simulated'];
const SOURCE = '(source: <file or link>)';
/** Where a person signs the research. "unknown" is a feature.json that cannot be used. */
const NEEDS_HEADING = [...DESIGNED, 'unknown'];

const ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])(?:\s+(.*))?$/;
const MARK = new RegExp(`^\\[(${CLASSES.join('|')})\\](?=\\s|$)`);

/** A line across the page, such as "- - -", which looks like a list item. */
const BREAK = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;

/**
 * The lines of a document, with those in code blocks and comments empty, so that the numbers stay right.
 * `openFence` is the number of the line that starts a code block without an end, or null.
 */
function readProse(text) {
  let fence = null;
  const kept = text.split('\n').map((line, i) => {
    if (fence) {
      const [, end] = /^\s*(`{3,}|~{3,})\s*$/.exec(line) ?? [];
      if (end?.startsWith(fence.mark)) fence = null;
      return '';
    }
    // A line with more backticks further on, as in ```x```, holds inline code.
    const [, mark] = /^\s*(`{3,}(?!.*`)|~{3,})/.exec(line) ?? [];
    if (mark) fence = { mark, line: i + 1 };
    return mark ? '' : line;
  });
  const lines = kept.join('\n').replace(/<!--[^]*?-->/g, (comment) => comment.replace(/[^\n]/g, '')).split('\n');
  return { lines, openFence: fence?.line ?? null };
}

/** Whether the text of a heading is "Findings", also in the form "## Findings ##". */
function isFindings(title) {
  const words = title.trim().split(/\s+/);
  if (/^#+$/.test(words.at(-1))) words.pop();
  return words.join(' ').toLowerCase() === 'findings';
}

/**
 * The findings among the list items as {line, text}, and whether there is a section "Findings". Every item in that
 * section and below its subheadings is a finding, also an indented one. An item elsewhere is one if it has a class.
 */
function readFindings(lines) {
  const items = [];
  let [hasSection, inSection, item, isAfterGap] = [false, false, null, false];
  lines.forEach((line, i) => {
    const heading = /^ {0,3}(#{1,6})\s+(.*)$/.exec(line);
    const found = ITEM.exec(line);
    if (heading) {
      item = null;
      if (heading[1].length <= 2) inSection = heading[1].length === 2 && isFindings(heading[2]);
      hasSection ||= inSection;
    } else if (BREAK.test(line)) {
      item = null;
    } else if (found) {
      const start = (found[1] ?? '').trim();
      item = { line: i + 1, text: start, isFinding: inSection || MARK.test(start) };
      items.push(item);
    } else if (line.trim() && item) {
      // After an empty line, only an indented line still belongs to the item.
      if (isAfterGap && !/^\s/.test(line)) item = null;
      else item.text += ` ${line.trim()}`;
    }
    isAfterGap = !line.trim();
  });
  return { hasSection, findings: items.filter(({ isFinding }) => isFinding) };
}

/** Takes the source from the end of a finding: {claim, source}. The source is empty when there is none. */
function splitSource(text) {
  const at = text.lastIndexOf('(source:');
  const [, source = ''] = at < 0 ? [] : /^\(source:(.*)\)\.?$/.exec(text.slice(at)) ?? [];
  return !/[\p{L}\p{N}]/u.test(source) ? { claim: text, source: '' } : { claim: text.slice(0, at).trim(), source: source.trim() };
}

function isFile(root, rel) {
  try {
    return fs.statSync(resolveProjectFile(root, rel)).isFile();
  } catch {
    // It does not exist, lies outside the project or is no name of a file at all.
    return false;
  }
}

/** Whether a part of a source, such as "notes.md, page 2", is a link or a file that exists. */
function isThere(root, part) {
  const target = (/^\[[^\]]*\]\((.+?)\)/.exec(part)?.[1] ?? part).replaceAll('`', '');
  if (/^https?:\/\/\S/i.test(target)) return true;
  // The place in the file follows a comma or a "#". Either can also be part of its name.
  return [target, target.split(', ')[0], target.split('#')[0]].some((name) => isFile(root, name.trim()));
}

/** What is wrong with one finding, as [severity, message], or null. */
function judge({ text }, root) {
  const [mark, name] = MARK.exec(text) ?? [];
  if (!mark) {
    return ['error', `does not start with a class. Begin the item with ${CLASSES.map((one) => `[${one}]`).join(', ')}, `
      + 'or move it out of "## Findings" if it is no finding'];
  }
  const { claim, source } = splitSource(text.slice(mark.length).trim());
  if (!claim) return ['error', `has only ${mark}: say what was found`];
  if (name === 'assumed' && !source) return null;
  if (!source) return ['error', `is ${name}, but does not end with ${SOURCE}. Name the source, or mark it [assumed]`];
  const missing = source.split(';').map((part) => part.trim()).filter((part) => part && !isThere(root, part));
  if (!missing.length) return null;
  return ['note', `names a source that is neither a link nor a file of this project: ${missing.join('; ')}. `
    + 'Correct the path from the project folder. If the file is kept elsewhere, make sure that it exists'];
}

function checkDocument({ id, file }, { root, changeType, readText }) {
  const text = readText(file);
  if (text === null) return [];
  const problem = (severity, message, line = null) => ({ id, file, line, message, severity });
  const { lines, openFence } = readProse(text);
  const { hasSection, findings } = readFindings(lines);
  const found = findings.flatMap((item) => {
    const [severity, message] = judge(item, root) ?? [];
    return severity ? [problem(severity, message, item.line)] : [];
  });
  if (openFence) {
    found.push(problem('error', 'starts a code block that is never closed, so nothing after this line was checked: close it', openFence));
  } else if (!hasSection && NEEDS_HEADING.includes(changeType)) {
    found.push(problem('error', 'has no heading "## Findings": put what was found there, one list item for each finding'));
  } else if (!hasSection && !findings.length) {
    found.push(problem('note', 'has no heading "## Findings", so nothing in it was checked. If it holds findings, put them there, one list item for each'));
  } else if (!findings.length) {
    found.push(problem('note', 'has no list item under "## Findings". That is right if nothing is known yet. '
      + 'Findings in text or tables are not checked: write each one as a list item'));
  }
  return found;
}

/**
 * Every finding says how it is known and where it comes from, in every type of work. Without research there
 * is nothing to check.
 */
function check(context) {
  const { root, slug, changeType, feature, nodes, readText } = context;
  const documents = [...nodes.values()].filter(({ kind, scope, data }) => kind === 'DOC' && scope === 'feature' && data.kind === 'research');
  const usual = `docs/ux-superpowers/features/${slug}/research.md`;
  const isListed = [...nodes.values()].some(({ kind, file }) => kind === 'DOC' && samePath(path.join(root, file), path.join(root, usual)));
  const isUnlisted = feature && DESIGNED.includes(changeType) && !isListed && readText(usual) !== null;
  return [
    ...(isUnlisted ? [{
      id: null, file: usual, severity: 'error',
      message: 'is not listed under "documents" in feature.json, so nobody checks or signs it: add it with the kind "research"',
    }] : []),
    ...documents.flatMap((node) => checkDocument(node, context)),
  ];
}

module.exports = { rule: 'research', check };
