'use strict';

const { isUtf8 } = require('node:buffer');
const { createHash } = require('node:crypto');
const fs = require('node:fs');

const BINARY_SNIFF_BYTES = 8000;

/** Removes differences that editors and git introduce without changing the content. */
function normalizeText(text) {
  // trimEnd also drops the CR of a CRLF line ending.
  return text
    .normalize('NFC')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n');
}

/** JSON with object keys in a fixed order, so equal values give equal text. */
function canonicalJson(value) {
  return JSON.stringify(value, (key, item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map((name) => [name, item[name]]));
  });
}

function sha256(input) {
  return createHash('sha256').update(input).digest('hex');
}

/** Text is normalized before hashing. Anything that is not UTF-8 text is hashed raw. */
function hashBuffer(buf) {
  // Decoding invalid UTF-8 would make different files look the same.
  const isText = !buf.subarray(0, BINARY_SNIFF_BYTES).includes(0) && isUtf8(buf);
  return sha256(isText ? normalizeText(buf.toString('utf8')) : buf);
}

function hashFile(absPath) {
  return hashBuffer(fs.readFileSync(absPath));
}

module.exports = { normalizeText, canonicalJson, sha256, hashBuffer, hashFile };
