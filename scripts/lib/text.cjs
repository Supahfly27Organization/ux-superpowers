'use strict';

const LINE_BREAKS = /[\t\n\v\f\r\u0085\u2028\u2029]/g;
// Control and escape codes, characters that change the direction of text, and everything without a visible form.
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}]/gu;

/**
 * Text that came from outside (a file, a record, an argument), made safe to show to a person as part
 * of a line: it cannot start a line of its own, hide what stands near it or reorder it. A long text is
 * cut with a visible mark. Use it for showing only; records keep the text as it was given.
 */
function cleanText(text, limit = 300) {
  const line = String(text ?? '').replace(LINE_BREAKS, ' ').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  const characters = [...line];
  if (characters.length <= limit) return line;
  return `${characters.slice(0, limit).join('')} [cut: ${characters.length - limit} more characters]`;
}

/** A function that gives the number of the line of a place in the text. */
function lineFinder(text) {
  const starts = [0, ...[...text.matchAll(/\n/g)].map(({ index }) => index + 1)];
  return (at) => {
    let [low, high] = [0, starts.length];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (starts[middle] <= at) low = middle;
      else high = middle;
    }
    return low + 1;
  };
}

module.exports = { cleanText, lineFinder };
