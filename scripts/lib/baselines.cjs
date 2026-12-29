'use strict';

const path = require('node:path');
const { findFiles } = require('./paths.cjs');

// The pictures that visual tests compare with. Playwright puts them into <test file>-snapshots, or into __screenshots__ as its
// documentation shows it. Pictures that a project keeps elsewhere are not known here.

const PICTURE = /\.(png|jpe?g|webp)$/i;
const FOLDER = /(^|\/)([^/]+-snapshots|__screenshots__)\//;

const isBaseline = (file) => PICTURE.test(file) && FOLDER.test(file);

/** The pictures of these test files, which are named as in a report: from the folder of the tests. */
function baselinesOf(root, tests) {
  const names = new Set(tests.map((file) => file.replaceAll('\\', '/')));
  const isOf = (file) => [...names].some((name) =>
    `/${file}`.includes(`/${name}-snapshots/`) || (/(^|\/)__screenshots__\//.test(file) && file.includes(`/${path.posix.basename(name)}/`)));
  return ['**/*-snapshots/**', '**/__screenshots__/**'].flatMap((glob) => [...findFiles(root, glob)])
    .filter((file) => isBaseline(file) && isOf(file)).sort();
}

module.exports = { baselinesOf, isBaseline };
