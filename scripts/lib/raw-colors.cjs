'use strict';

/** The names of colors in CSS. `transparent` and `currentColor` are no fixed colors. */
const NAMES = new Set(`aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
  cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey
  darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey
  darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite
  gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon
  lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue
  lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid
  mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin
  navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff
  peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver
  skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow
  yellowgreen`.split(/\s+/));

const FUNCTION = /(?<![\w$@.-])(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(([^()]*)\)/gi;
const HEX = /(?<![\w&/#-])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/gi;
const WORD = /(?<![\w$@.#/-])[a-z]{3,20}(?![\w(./-])/gi;
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:%|deg|g?rad|turn)?$|^none$/i;
/** Functions whose arguments are names of something else. */
const LOOKUP = /(?:get|(?<![\w-])(?:theme|tokens?|attr|env))\([^()]*\)/gi;
/** Quoted texts and addresses: "gold.png" and url(#fade) hold no color. The end can be missing. */
const ADDRESS = /"(?:\\[^]|[^"\\])*"?|'(?:\\[^]|[^'\\])*'?|(?<![\w-])(?:url|src)\((?:[^()]|\([^()]*\))*\)?/gi;

const blank = (text) => ' '.repeat(text.length);

/** The numbers of a color function, or null when one of its arguments is a variable or a calculation. */
function numbersOf(name, args) {
  const parts = args.split(/[\s,/]+/).filter(Boolean);
  if (name.toLowerCase() === 'color') parts.shift(); // The color space.
  return parts.length >= 3 && parts.every((part) => NUMBER.test(part)) ? parts : null;
}

/** True for a color without any opacity. It is another way to write `transparent`. */
function isInvisible(numbers) {
  return numbers.length > 3 && Number.parseFloat(numbers[3]) === 0;
}

/**
 * The fixed colors in the value of a property, as [{index, text}]. With `names` also words such as `white`: ask for them only
 * where the value is known to be a color. Addresses and quoted texts hold none. Comments have to be taken out before.
 */
function colorsIn(value, { names = false } = {}) {
  const found = [];
  const add = (index, text) => found.push({ index, text });
  let rest = value.replace(ADDRESS, blank).replace(FUNCTION, (text, name, args, index) => {
    const numbers = numbersOf(name, args);
    if (!numbers) return text;
    if (!isInvisible(numbers)) add(index, text);
    return blank(text);
  });
  rest = rest.replace(HEX, (text, index) => {
    if (!/^#(?:...0|.{6}00)$/.test(text)) add(index, text);
    return blank(text);
  });
  if (names) {
    for (const { 0: text, index } of rest.replace(LOOKUP, blank).matchAll(WORD)) {
      if (NAMES.has(text.toLowerCase())) add(index, text);
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

/** One spelling for the same color, to compare two of them. It converts no notation into another. */
function sameSpelling(color) {
  const text = color.toLowerCase().replace(/\s+/g, ' ').trim();
  if (text === 'white') return '#ffffff';
  if (text === 'black') return '#000000';
  return /^#.{3,4}$/.test(text) ? `#${[...text.slice(1)].map((digit) => digit + digit).join('')}` : text;
}

module.exports = { colorsIn, sameSpelling };
