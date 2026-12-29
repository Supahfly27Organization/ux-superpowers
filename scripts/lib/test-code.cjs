'use strict';

const fs = require('node:fs');
const path = require('node:path');

// What the code of a test file tells about it, found by a search in its text. Nothing of the project is run.

/** Files above this size are generated, and nobody marked a test in them by hand. */
const MAX_TEST_BYTES = 1024 * 1024;
/** How long the word before the name in an import can be, with its spaces. */
const MAX_IMPORT_WORD = 100;
/** How many files a test may be away from the one that imports Playwright: fixtures often build on other fixtures. */
const MAX_STEPS = 2;

/** A string, a comment to the end of the line, or the start of another comment. A string also matches without its end. */
const STRING_OR_COMMENT = /'(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?|`(?:\\.|[^`\\])*`?|\/\/[^\n]*|\/\*/g;
/** What stands before the name of the package or file in an import, an export or a require. */
const BEFORE_IMPORT = /\b(?:from|import|(?:import|require)\s*\()\s*$/;
const BROWSER_TOOL = /^(?:@playwright\/|(?:playwright|cypress|@testing-library\/cypress)(?:\/|$))/;
/** In a helper, `playwright` alone only drives a browser, for whatever purpose. */
const BROWSER_TOOL_OF_HELPER = /^(?:@playwright\/|(?:cypress|@testing-library\/cypress)(?:\/|$))/;
/** The default name or folder of a Cypress test. Such a test normally imports nothing. */
const CYPRESS_FILE = /\.cy\.[jt]sx?$|(?:^|\/)cypress\//i;
/** A test that imports one of these packages, itself or in a helper, runs in Vitest or Jest. */
const UNIT_TOOL = /^(?:(?:vitest|@jest\/globals)(?:\/|$)|@testing-library\/(?!cypress(?:\/|$)))/;
const ENDINGS = ['', '.ts', '.tsx', '.js', '.jsx', '.mts', '.mjs', '.cts', '.cjs'];

/** `test.fails(…)`, or the options `{ fails: true }` between the title and the function of a test. */
const EXPECTED_TO_FAIL = [
  /\b(?:test|it)(?:\s*\.\s*\w+){0,4}\s*\.\s*(?:fails|failing)\b/,
  /['"`]\s*,\s*\{(?:[^{}]|\{[^{}]{0,200}\}){0,200}\bfails\s*:\s*true\b(?:[^{}]|\{[^{}]{0,200}\}){0,200}\}\s*,\s*(?:async\b|function\b|\(|\w+\s*=>)/,
];

/** The text of a test file, or an empty one when it cannot be read or is too large. */
function readTest(file) {
  try {
    const stat = fs.statSync(file);
    return stat.isFile() && stat.size <= MAX_TEST_BYTES ? fs.readFileSync(file, 'utf8') : '';
  } catch {
    return '';
  }
}

/**
 * The code without its comments, and the names that it imports. An import is only one outside of strings and comments.
 * A start of a comment without an end is none: it is part of a regular expression.
 */
function readCode(text) {
  const kept = [];
  const imports = new Set();
  const lastEnd = text.lastIndexOf('*/');
  let from = 0;
  let before = 0;
  const tokens = new RegExp(STRING_OR_COMMENT);
  for (let match = tokens.exec(text); match; match = tokens.exec(text)) {
    const [token] = match;
    let end = tokens.lastIndex;
    if (token === '/*' && lastEnd < end) continue;
    if (token.startsWith('/')) {
      if (token === '/*') end = text.indexOf('*/', end) + 2;
      kept.push(text.slice(from, match.index));
      from = end;
      tokens.lastIndex = end;
    } else if (BEFORE_IMPORT.test(text.slice(Math.max(before, match.index - MAX_IMPORT_WORD), match.index))) {
      imports.add(token.slice(1, -1));
    }
    before = end;
  }
  return { code: [...kept, text.slice(from)].join(' '), imports: [...imports] };
}

function hasExpectedToFail(text) {
  const { code } = readCode(text);
  return EXPECTED_TO_FAIL.some((pattern) => pattern.test(code));
}

/** The file of the project that a relative path in an import means, or null. TypeScript also writes .js for a .ts file. */
function resolveImport(root, from, name) {
  const base = path.resolve(path.dirname(from), name);
  const inside = path.relative(root, base);
  if (inside.startsWith('..') || path.isAbsolute(inside)) return null;
  const bases = [base, base.replace(/\.([cm]?)js(x?)$/, '.$1ts$2'), base.replace(/\.js$/, '.tsx'), path.join(base, 'index')];
  return bases.flatMap((one) => ENDINGS.map((ending) => one + ending))
    .find((file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile()) ?? null;
}

/** The names that the helpers of a test import: the files of the project that it imports, and those that they import. */
function importsOfHelpers(root, file, imports) {
  const seen = new Set([file]);
  const found = [];
  let level = [{ from: file, imports }];
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const next = [];
    for (const one of level) {
      for (const name of one.imports.filter((other) => /^\.{1,2}(?:\/|$)/.test(other))) {
        const helper = resolveImport(root, one.from, name);
        if (!helper || seen.has(helper)) continue;
        seen.add(helper);
        next.push({ from: helper, imports: readCode(readTest(helper)).imports });
      }
    }
    found.push(...next.flatMap((helper) => helper.imports));
    level = next;
  }
  return found;
}

/**
 * Whether a test is one for a browser. What the test itself imports decides first, then its name and folder, then
 * what its helpers import. Names that only the configuration can resolve, such as `@/fixtures`, are not followed.
 */
function isBrowserTest(root, rel, text) {
  const { imports } = readCode(text);
  if (imports.some((name) => UNIT_TOOL.test(name))) return false;
  if (CYPRESS_FILE.test(rel) || imports.some((name) => BROWSER_TOOL.test(name))) return true;
  const project = path.resolve(root);
  const others = importsOfHelpers(project, path.join(project, rel), imports);
  return !others.some((name) => UNIT_TOOL.test(name)) && others.some((name) => BROWSER_TOOL_OF_HELPER.test(name));
}

module.exports = { hasExpectedToFail, isBrowserTest, readCode, readTest };
