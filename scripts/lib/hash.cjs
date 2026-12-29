'use strict';

const { isUtf8 } = require('node:buffer');
const { createHash } = require('node:crypto');
const fs = require('node:fs');

const BINARY_SNIFF_BYTES = 8000;

// The lookbehind keeps long runs of spaces inside a line from being rescanned.
const ASCII_TRAILING_SPACE = /(?<![\t\v\f\r ])[\t\v\f\r ]+$/;

// Trimming also drops the CR of a CRLF line ending.
function trimLines(text, trim) {
  return text.split('\n').map(trim).join('\n');
}

/** Removes differences that editors and git introduce without changing the content. */
function normalizeText(text) {
  return trimLines(text.replace(/^\uFEFF/, '').normalize('NFC'), (line) => line.trimEnd());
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

/** True for a file with a NUL byte near its start. */
const isBinary = (buf) => buf.subarray(0, BINARY_SNIFF_BYTES).includes(0);

/** Text is normalized before hashing; a file with a NUL byte near its start is hashed raw. */
function hashBuffer(buf) {
  if (isBinary(buf)) return sha256(buf);
  if (isUtf8(buf)) return sha256(normalizeText(buf.toString('utf8')));
  // latin1 maps each byte to one character, so different bytes stay different.
  // Only ASCII whitespace is trimmed: higher bytes may belong to a character.
  const trimmed = trimLines(buf.toString('latin1'), (line) => line.replace(ASCII_TRAILING_SPACE, ''));
  return sha256(Buffer.from(trimmed, 'latin1'));
}

function hashFile(absPath) {
  return hashBuffer(fs.readFileSync(absPath));
}

/**
 * A hash that stays the same when a formatter changes the text: without whitespace, quotes, commas,
 * semicolons and round brackets, and without a backslash directly before a quote, which other quotes around
 * the text can make needless. Null for content that is not text.
 */
function hashLoosely(buf) {
  if (!isUtf8(buf) || buf.includes(0)) return null;
  return sha256(buf.toString('utf8').normalize('NFC').replace(/\\(?=['"`])|[\s'"`,;()]+/g, ''));
}

module.exports = { BINARY_SNIFF_BYTES, normalizeText, canonicalJson, sha256, hashBuffer, hashFile, hashLoosely, isBinary };
