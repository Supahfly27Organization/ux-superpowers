'use strict';

const path = require('node:path');
const { cleanText } = require('./text.cjs');

// Names that come from outside, before they become a path in the project.

/** Longer paths do not fit below the folder of a revision on Windows, where 260 characters are the limit for a whole path. */
const MAX_PATH = 140;
/** What Windows does not allow in a name, and characters that hide or turn around a part of it. */
const FORBIDDEN = /[<>:"|?*\\\p{Cc}\p{Cf}\p{Cs}\u2028\u2029\ufffd]/u;
const RESERVED = /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[\d¹²³])(?:\.|$)/i;

/** A name from outside as a quotation, safe to print. */
const quoteName = (name, limit = 160) => `"${cleanText(name, limit).replaceAll('"', "'")}"`;

/** Why a path with "/" between its parts cannot be stored below a folder, or null. */
function explainName(name) {
  const shown = quoteName(name);
  const parts = name.split('/');
  if (path.posix.isAbsolute(name) || path.win32.isAbsolute(name) || /^[a-z]:/i.test(name)) return `${shown} is a whole path and leads out of the folder`;
  if (parts.includes('..') || name.split('\\').includes('..')) return `${shown} leads out of the folder`;
  if (parts.some((part) => part === '' || part === '.')) return `${shown} is no usable name`;
  const wrong = FORBIDDEN.exec(name)?.[0];
  if (wrong) {
    const what = /[<>:"|?*\\]/.test(wrong) ? `the character ${wrong}` : 'a character that nobody can see or read';
    return `${shown} has ${what} in its name, which does not work on every computer. Rename it`;
  }
  if (parts.some((part) => /[. ]$/.test(part))) return `${shown} has a name that ends with a dot or a space, which Windows does not allow. Rename it`;
  if (parts.some((part) => RESERVED.test(part))) return `${shown} has a name that Windows keeps for itself. Rename it`;
  if ([...name].length > MAX_PATH) return `${shown} has a path of more than ${MAX_PATH} characters. Shorten it`;
  return null;
}

/** Pairs of paths, or of their folders, that are one and the same where case or the form of accents does not count. */
function findClashes(names) {
  const known = new Map();
  const clashes = new Map();
  for (const name of names) {
    const parts = name.split('/');
    for (let end = 1; end <= parts.length; end += 1) {
      const part = parts.slice(0, end).join('/');
      const key = part.normalize('NFC').toLowerCase();
      if (!known.has(key)) known.set(key, part);
      else if (known.get(key) !== part && !clashes.has(key)) clashes.set(key, [known.get(key), part]);
    }
  }
  return [...clashes.values()];
}

module.exports = { explainName, findClashes, quoteName };
