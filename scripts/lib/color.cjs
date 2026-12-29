'use strict';

/** The names of CSS with their hex values. */
const NAMED = Object.fromEntries(('aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 '
  + 'black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 '
  + 'chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b '
  + 'darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f '
  + 'darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f '
  + 'darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 '
  + 'dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 '
  + 'goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 '
  + 'ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 '
  + 'lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a '
  + 'lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 '
  + 'limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 '
  + 'mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 '
  + 'midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 '
  + 'olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee '
  + 'palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 '
  + 'rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 '
  + 'seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa '
  + 'springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 '
  + 'white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32').match(/\w+ \w{6}/g).map((pair) => pair.split(' ')));

/** The colors that the system decides, in lower case. They are colors, but nobody knows here which. */
const SYSTEM = new Set(('accentcolor accentcolortext activetext buttonborder buttonface buttontext canvas canvastext field fieldtext graytext '
  + 'highlight highlighttext linktext mark marktext selecteditem selecteditemtext visitedtext currentcolor').split(' '));

// ---- Reading one color

/** No color is longer, apart from one with a calculation in it, which is not read anyway. */
const MAX_LENGTH = 200;
const NUMBER = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/;
const DEGREES = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };

const clamp = (value, from = 0, to = 1) => Math.min(to, Math.max(from, value));

function hexToRgb(digits) {
  if (![3, 4, 6, 8].includes(digits.length)) return null;
  const pairs = digits.length < 5 ? [...digits].map((digit) => digit + digit) : digits.match(/../g);
  const [r, g, b, alpha = 1] = pairs.map((pair) => parseInt(pair, 16) / 255);
  return { r, g, b, alpha };
}

/** The parts between the brackets as [{value, unit}] with `isLegacy` for the form with commas, or null. `none` counts as 0. */
function readParts(body) {
  const isLegacy = body.includes(',');
  const [main, alpha, ...more] = isLegacy ? [body] : body.split('/');
  if (more.length) return null;
  const texts = isLegacy ? main.split(',') : main.trim().split(/\s+/);
  if (alpha !== undefined) {
    if (texts.length !== 3) return null;
    texts.push(alpha);
  }
  const parts = texts.map((text) => {
    if (text.trim() === 'none' && !isLegacy) return { value: 0, unit: 'none' };
    const [, number, unit = ''] = NUMBER.exec(text.trim()) ?? [];
    return number === undefined ? null : { value: Number(number), unit };
  });
  if (parts.includes(null) || parts.length < 3 || parts.length > 4) return null;
  return !isLegacy && parts.length === 4 && alpha === undefined ? null : { parts, isLegacy };
}

/** A number, or a percentage of `whole`. Null when it has another unit. */
const amount = ({ value, unit }, whole) => (['', 'none'].includes(unit) ? value : unit === '%' ? (value / 100) * whole : null);
/** An angle in degrees, from 0 to 360. */
function angle({ value, unit }) {
  if (unit === '%') return null;
  const degrees = (value * (DEGREES[unit] ?? 1)) % 360;
  return degrees < 0 ? degrees + 360 : degrees;
}

function fromRgb(parts, isLegacy) {
  const units = new Set(parts.map(({ unit }) => unit));
  if (isLegacy && units.size > 1) return null;
  return parts.map((part) => amount(part, 255) / 255);
}

function fromHsl([hue, saturation, lightness], isLegacy) {
  if (isLegacy && (saturation.unit !== '%' || lightness.unit !== '%')) return null;
  const [h, s, l] = [angle(hue), clamp(amount(saturation, 100) / 100), clamp(amount(lightness, 100) / 100)];
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * clamp(Math.min(k - 3, 9 - k), -1, 1);
  };
  return [channel(0), channel(8), channel(4)];
}

/** By the matrices of https://bottosson.github.io/posts/oklab/. */
function fromOklch([lightness, chroma, hue]) {
  const [l, c, h] = [clamp(amount(lightness, 1)), Math.max(0, amount(chroma, 0.4)), (angle(hue) * Math.PI) / 180];
  const [a, b] = [c * Math.cos(h), c * Math.sin(h)];
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ].map((linear) => (linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055));
}

/** The units that are allowed for each of the three parts. */
const NUMBERS = ['', '%', 'none'];
const ANGLE = ['', 'none', ...Object.keys(DEGREES)];
const FORMS = {
  rgb: { units: [NUMBERS, NUMBERS, NUMBERS], convert: fromRgb },
  hsl: { units: [ANGLE, NUMBERS, NUMBERS], convert: fromHsl },
  oklch: { units: [NUMBERS, NUMBERS, ANGLE], convert: fromOklch, isNew: true },
};

/**
 * A color as {r, g, b, alpha}, each from 0 to 1, with the red, green and blue that a screen gets. Reads hex, rgb(), hsl(), oklch()
 * and the names of CSS. A color outside of sRGB is cut to the nearest value of each channel, as browsers do. Null for all
 * else: var(), color-mix(), calculations, currentColor, and notations such as lab().
 */
function parseColor(text) {
  if (typeof text !== 'string' || text.length > MAX_LENGTH) return null;
  const value = text.trim().toLowerCase();
  if (value === 'transparent') return { r: 0, g: 0, b: 0, alpha: 0 };
  if (Object.hasOwn(NAMED, value)) return hexToRgb(NAMED[value]);
  if (/^#[\da-f]+$/.test(value)) return hexToRgb(value.slice(1));
  const [, name, body] = /^(rgb|hsl|oklch)a?\(([^()]*)\)$/.exec(value) ?? [];
  if (!name || value.startsWith('oklcha')) return null;
  const { parts, isLegacy } = readParts(body) ?? {};
  const { units, convert, isNew } = FORMS[name];
  if (!parts || (isLegacy && isNew) || units.some((allowed, i) => !allowed.includes(parts[i].unit))) return null;
  const alpha = parts[3] ? amount(parts[3], 1) : 1;
  const channels = alpha === null ? null : convert(parts.slice(0, 3), isLegacy);
  if (!channels) return null;
  // A screen has 256 steps for each channel. The checks of browsers calculate with these too.
  const [r, g, b] = channels.map((channel) => Math.round(clamp(channel) * 255) / 255);
  return { r, g, b, alpha: clamp(alpha) };
}

/** Whether two values are the same color. Values that cannot be read are the same only as text. */
function isSameColor(a, b) {
  const [one, other] = [parseColor(a), parseColor(b)];
  if (!one || !other) return !one && !other && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  return ['r', 'g', 'b', 'alpha'].every((channel) => Math.abs(one[channel] - other[channel]) < 1 / 510);
}

// ---- Contrast

const toLinear = (channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
/** The relative luminance of WCAG 2.2. */
const luminance = ({ r, g, b }) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

/**
 * The contrast of WCAG 2.2 between a color and the ground below it, from 1 to 21. A transparent color counts as it looks on that
 * ground. Null when one of them cannot be read, or when the ground is transparent itself: what lies below it is not known then.
 */
function contrast(color, ground) {
  const [above, below] = [parseColor(color), parseColor(ground)];
  if (!above || !below || below.alpha < 1) return null;
  const mix = (channel) => above[channel] * above.alpha + below[channel] * (1 - above.alpha);
  const [light, dark] = [luminance({ r: mix('r'), g: mix('g'), b: mix('b') }), luminance(below)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

// ---- Finding colors in a CSS value

/** A color function without another function in it. */
const FUNCTION = /(?<![\w$@.-])(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(([^()]*)\)/gi;
const HEX = /(?<![\w&/#-])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/gi;
const WORD = /(?<![\w$@.#/-])[a-z]{3,20}(?![\w(./-])/gi;
const ARGUMENT = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:%|deg|g?rad|turn)?$|^none$/i;
/** Functions whose arguments are names of something else. */
const LOOKUP = /(?:get|(?<![\w-])(?:theme|tokens?|attr|env))\([^()]*\)/gi;
/** Quoted texts and addresses: "gold.png" and url(#fade) hold no color. The end can be missing. */
const ADDRESS = /"(?:\\[^]|[^"\\])*"?|'(?:\\[^]|[^'\\])*'?|(?<![\w-])(?:url|src)\((?:[^()]|\([^()]*\))*\)?/gi;

const blank = (text) => ' '.repeat(text.length);

/** The numbers of a color function, or null when one of its arguments is a variable or a calculation. */
function numbersOf(name, args) {
  const parts = args.split(/[\s,/]+/).filter(Boolean);
  if (name.toLowerCase() === 'color') parts.shift(); // The color space.
  return parts.length >= 3 && parts.every((part) => ARGUMENT.test(part)) ? parts : null;
}

/** True for a color without any opacity. It is another way to write `transparent`. */
function isInvisible(numbers) {
  return numbers.length > 3 && Number.parseFloat(numbers[3]) === 0;
}

/**
 * The fixed colors in the value of a property, as [{index, text}]. With `names` also words such as `white`: ask for them only
 * where the value is known to be a color. Addresses and quoted texts hold none. Comments have to be taken out before.
 */
function findColors(value, { names = false } = {}) {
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
      if (Object.hasOwn(NAMED, text.toLowerCase())) add(index, text);
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

/** The names of the functions around a place in a value, from the outside in: ["color-mix"] for "white" in "color-mix(in srgb, white, red)". */
function functionsAround(value, index) {
  const open = [];
  for (const { 0: text, 1: name } of value.slice(0, index).matchAll(/(?<![\w-])([\w-]*)\(|\)/g)) {
    if (text === ')') open.pop();
    else open.push(name.toLowerCase());
  }
  return open;
}

module.exports = { SYSTEM, contrast, findColors, functionsAround, isSameColor, parseColor };
