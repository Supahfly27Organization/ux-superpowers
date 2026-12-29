'use strict';

const fs = require('node:fs');
const path = require('node:path');

// What the code of a test file tells about it, found by a search in its text. Nothing of the project is run.

/** Files above this size are generated, and nobody marked a test in them by hand. */
const MAX_TEST_BYTES = 1024 * 1024;
/** How many files a test may be away from the one that imports Playwright: fixtures often build on other fixtures. */
const MAX_STEPS = 2;

/** A string, a comment to the end of the line, or the start of another comment. A string also matches without its end. */
const STRING_OR_COMMENT = /'(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?|`(?:\\.|[^`\\])*`?|\/\/[^\n]*|\/\*/g;
/** The package or file of an import, export or require. */
const IMPORT = /\b(?:from|import|require)\s*(?:\(\s*)?['"`]([^'"`\n]+)['"`]/g;
const BROWSER_TOOL = /^(?:@playwright\/|(?:playwright|cypress|@testing-library\/cypress)(?:\/|$))/;
/** The default name of a Cypress test. Such a test normally imports nothing. */
const CYPRESS_FILE = /\.cy\.[jt]sx?$/i;
/** A test with one of these packages runs in Vitest or Jest, whatever its helpers import. */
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

/** The code without its comments. A start of a comment without an end is none: it is part of a regular expression. */
function withoutComments(code) {
  const kept = [];
  const lastEnd = code.lastIndexOf('*/');
  let from = 0;
  const tokens = new RegExp(STRING_OR_COMMENT);
  for (let match = tokens.exec(code); match; match = tokens.exec(code)) {
    let end = tokens.lastIndex;
    if (match[0] === '/*') {
      if (lastEnd < end) continue;
      end = code.indexOf('*/', end) + 2;
    } else if (!match[0].startsWith('//')) continue;
    kept.push(code.slice(from, match.index));
    from = end;
    tokens.lastIndex = end;
  }
  return [...kept, code.slice(from)].join(' ');
}

function hasExpectedToFail(text) {
  const code = withoutComments(text);
  return EXPECTED_TO_FAIL.some((pattern) => pattern.test(code));
}

const importsOf = (text) => [...new Set([...withoutComments(text).matchAll(IMPORT)].map(([, name]) => name))];

/** The file of the project that a relative path in an import means, or null. TypeScript also writes .js for a .ts file. */
function resolveImport(root, from, name) {
  const base = path.resolve(path.dirname(from), name);
  const inside = path.relative(root, base);
  if (inside.startsWith('..') || path.isAbsolute(inside)) return null;
  const bases = [base, base.replace(/\.([cm]?)js(x?)$/, '.$1ts$2'), base.replace(/\.js$/, '.tsx'), path.join(base, 'index')];
  return bases.flatMap((one) => ENDINGS.map((ending) => one + ending))
    .find((file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile()) ?? null;
}

/**
 * Whether a test is one for a browser: it has the name of a Cypress test, or its file, or a file of the project that
 * it imports, imports Playwright or Cypress. Names that only the configuration can resolve, such as `@/fixtures`, are
 * not followed.
 */
function isBrowserTest(root, file, text) {
  const project = path.resolve(root);
  let level = [{ file: path.resolve(project, file), imports: importsOf(text) }];
  if (level[0].imports.some((name) => UNIT_TOOL.test(name))) return false;
  if (CYPRESS_FILE.test(file)) return true;
  const seen = new Set([level[0].file]);
  for (let step = 0; level.length; step += 1) {
    if (level.some(({ imports }) => imports.some((name) => BROWSER_TOOL.test(name)))) return true;
    if (step === MAX_STEPS) return false;
    const next = [];
    for (const { file: from, imports } of level) {
      for (const name of imports.filter((one) => /^\.{1,2}(?:\/|$)/.test(one))) {
        const found = resolveImport(project, from, name);
        if (!found || seen.has(found)) continue;
        seen.add(found);
        next.push({ file: found, imports: importsOf(readTest(found)) });
      }
    }
    level = next;
  }
  return false;
}

module.exports = { hasExpectedToFail, isBrowserTest, readTest };
