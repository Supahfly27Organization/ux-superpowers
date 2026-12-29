'use strict';

const path = require('node:path');
const { findColors } = require('./color.cjs');
const { findUses } = require('./style-uses.cjs');

// Finds the places in a file that set how something looks. It knows no language completely: what it does not understand, it
// leaves out. So a color can be missed, but a word in a text or an address never counts as one.

const STYLE_FILES = ['.css', '.pcss', '.postcss', '.scss', '.less'];
const MARKUP_FILES = ['.html', '.htm', '.vue', '.svelte', '.astro'];
const CODE_FILES = ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts'];
/** How deep code in templates in code is followed. */
const MAX_DEPTH = 8;
/** How many blocks around a declaration are named. Nobody nests deeper on purpose. */
const MAX_BLOCKS = 50;
/** How far back the name is looked for that a value belongs to. */
const LOOK_BACK = 300;

/** Properties whose value can hold a color. In others a word such as "tan" or "gold" is a name. */
const COLOR_PROPERTY = new RegExp(`^(?:-webkit-|-moz-)?(?:${[
  'color', 'bgcolor', 'background(?:-color|-image)?',
  'border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?',
  'outline(?:-color)?', 'fill', 'stroke', '(?:box-|text-)?shadow', 'filter', 'backdrop-filter', 'column-rule(?:-color)?',
  'text-decoration(?:-color)?', '(?:caret|accent|flood|stop|lighting|scrollbar|shadow|tap-highlight|text-fill|text-stroke|text-emphasis)-color',
].join('|')})$`);
const SPACE_PROPERTY = /^(?:margin|padding|(?:row-|column-)?gap)\b/;
const CORNER = '(?:-webkit-|-moz-)?border-(?:(?:top|bottom)-(?:left|right)-|(?:start|end)-(?:start|end)-)?radius';
/** Properties for type and corners. */
const TYPE_PROPERTY = new RegExp(`^(?:font(?:-(?:size|family|weight))?|line-height|${CORNER})$`);
/** The color of a mask only says how much shows through. */
const IS_MASK = /^(?:-webkit-)?mask\b/;
/** Attributes and fields that hold an address, a name or something that a person chose. */
const NO_STYLE = /^(?:href|xlink:href|to|id|for|html-for|hash|url|path|key|target|selector|content|value|default-value|placeholder|aria-[\w-]+)$/;
/** The CSS name of a field such as `backgroundColor`, `style.color` or `style:color`. */
const cssName = (key) => key.split(/[.:]/).at(-1).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
/** "SiteLogo" and "logo.tsx", not "Logout" or "DialogOverlay". */
const LOGO = /(?:(?<![A-Za-z])logo|Logo)(?:s|type|mark)?(?![a-z])|LOGO|[Ww]ordmark/;
/** Elements that show the sign of another company, whose colors are its own. */
const BRAND = /(?:^|-)(?:apple|google|facebook|instagram|whats-?app|git-?hub|git-?lab|twitter|linked-?in|you-?tube|microsoft|pay-?pal|stripe|klarna|visa|master-?card|slack|discord|spotify)-(?:[\w-]*-)?(?:icon|logo|mark|sign-in-button)$/;
/** What is an icon, or only its frame, by the end of its name: "pay__icon" and "icon-wrap", not "icon-row" or "btn-with-icon". */
const ICON_NAME = /(?<!(?:^|[-_])(?:with|without|has|no|and))(?:^|[-_])(?:icons?|emoji|glyph)(?:[-_]+(?:wrap|wrapper|box|holder|circle))?$/;
const isIconName = (name) => ICON_NAME.test(cssName(name).toLowerCase());
/** The same for an element: `<SearchIcon>`, `<Icon.Home>` and `<IconHome>`, not `<IconButton>`. */
const isIconTag = (tag) => isIconName(tag) || isIconName(tag.split('.')[0]) || (/^Icon[A-Z]/.test(tag)
  && !/(?:Button|Row|Link|Label|Text|Title|Group|List|Item|Bar|Cell|Card|Input|Menu)$/.test(tag)) || /^Fa[A-Z\d]/.test(tag);
/** A class that starts with "icon" is the icon, as "icon-lg" and "icon-close" are, unless it says that there is text. */
const ICON_START = /^-?(?:icon|emoji|glyph)[-_]/;
/** In "icon-nav-left" and "icon-header-close" an arrow or a cross only says where it belongs. */
const BESIDE_ICON = /[-_](?:rows?|buttons?|btn|labels?|text|cells?|lists?|groups?|titles?|name|caption|items?|heading|description|desc|tooltip|count|picker|field|input|columns?|col|content|only|tabs?)(?:[-_]|$)|[-_](?:nav|header)(?:--[\w-]*)?$/;
/** The classes of the usual icon libraries. In these, "fa-list" is a picture of a list. */
const ICON_LIBRARY = /^(?:material-(?:symbols|icons)(?:-[\w-]+)?|bi|ti|fa[bdlrst]?|fa-(?!ul$)[\w-]+|codicon(?:-[\w-]+)?)$/;
/** The same for a class. */
function isIconClass(name) {
  const css = cssName(name).toLowerCase();
  // "pay__icon--big" is a variant of "pay__icon".
  return ICON_LIBRARY.test(css) || ICON_NAME.test(css) || ICON_NAME.test(css.replace(/--[\w-]*$/, '')) || (ICON_START.test(css) && !BESIDE_ICON.test(css));
}
/** The same for a list of classes. A variant such as `[&>.icon]:mr-2` is about another element. */
const hasIconClass = (classes) => classes.split(/\s+/).some((name) => /^[\w-]+$/.test(name) && isIconClass(name));
/** Attributes for a part of a drawing. A part can stand in a component of its own, without its `<svg>`. */
const DRAWING_NAME = /^(?:fill|stroke|(?:stop|flood|lighting)-color)$/;

const TAILWIND_COLOR = /^(?:bg|text|border(?:-[xytrblse])?|fill|stroke|ring(?:-offset)?|shadow|inset-shadow|drop-shadow|from|via|to|outline|decoration|accent|caret|divide|placeholder)$/;
const TAILWIND_SPACE = /^(?:[mp][xytrblse]?|gap(?:-[xy])?|space-[xy])$/;
const TAILWIND_CORNER = /^rounded(?:-[trblse]{1,2})?$/;
/** What Tailwind needs to know which property is meant, as in `text-[length:13px]`. */
const TAILWIND_HINT = /^(?:length|absolute-size|relative-size|percentage|number|weight|family-name|generic-name):/;
const IS_LENGTH = /^(?:(?:length|absolute-size|relative-size|percentage):|(?:\d+(?:\.\d+)?|\.\d+)(?:[a-z]{2,5}|%)$|(?:calc|clamp|min|max)\()/;

const blank = (text) => text.replace(/[^\n]/g, ' ');

// ---- CSS

/** What says nothing about the look: comments, texts and addresses. Interpolations become "$", which no value has as a number.
 * In an address the same part never stands twice in a row: without a closing bracket, that would take time with the square of the length. */
const CSS_SKIPPED = /\/\*[^]*?(?:\*\/|$)|(?<=^|[\s;{}])\/\/[^\n]*|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|(?<![\w-])url\([^()"']*(?:(?:"[^"\n]*"|'[^'\n]*')[^()"']*)?\)|[#@]\{[^{}]*\}/gi;
const maskCss = (css, { keepTexts = false } = {}) => css.replace(CSS_SKIPPED, (text) => {
  if (/^[#@]\{/.test(text)) return '$'.repeat(text.length);
  return keepTexts && /^["']/.test(text) ? text : blank(text);
});

/** A selector for the whole page or for a theme, where the values of tokens stand. */
const ROOT_PART = /^(?:&|:root|html|body|:host(?:\([^()]*\))?|\.(?:dark|light)|\.theme[\w-]*|\[[\w-]*(?:theme|mode|scheme)[^\]]*\]|:(?:where|is|not)\([^()]*\)|\s)+$/;
const isRoot = (selector) => selector.split(',').every((part) => ROOT_PART.test(part.trim()));

/** True for "print" and "print and (color)", not for "screen, print". With forced colors the system decides, too. */
const isPrintOnly = (media) => media.split(',').every((part) => /^\s*(?:(?:only\s+)?print\b|\(\s*forced-colors\s*:\s*active\s*\)\s*$)/i.test(part));

/** The block that a line such as "@media print" or ".button" opens inside another block. */
function openBlock(prelude, above) {
  const text = prelude.trim();
  const inside = above.inside.length < MAX_BLOCKS ? [...above.inside, text] : above.inside;
  if (!text.startsWith('@')) return { ...above, inside, isTop: false, isRoot: isRoot(text) };
  return {
    ...above,
    inside,
    isTop: false,
    isRoot: above.isRoot || /^@(?:theme|property)\b/.test(text),
    isPrint: above.isPrint || /^@page\b/.test(text) || (/^@media\b/.test(text) && isPrintOnly(text.slice('@media'.length))),
    isFontFace: above.isFontFace || /^@font-face\b/.test(text),
  };
}

/** Adds the declaration in `css` between two places. `source` is the same with its texts and comments. */
function addDeclaration(add, { css, source, at }, [from, to], block) {
  const text = css.slice(from, to);
  const start = from + text.length - text.trimStart().length;
  const statement = /^@([\w-]+)(?!\s*:)\b/.exec(text.trimStart());
  const colon = text.indexOf(':');
  if (statement) {
    const [, name] = statement;
    if (name === 'value') add({ at: at + start, name: null, value: text.trimStart(), place: 'variable' });
    else if (name === 'apply') addClasses((style) => add({ ...style, inside: block.inside }), text, at + from);
    else if (name === 'include') add({ at: at + start, name: null, value: text.trimStart(), place: 'unsure' });
    return;
  }
  const name = colon < 0 ? null : /(?<![\w$@-])([\w$@-]+)\s*$/.exec(text.slice(0, colon))?.[1].toLowerCase();
  if (!name || block.isFontFace) return; // A font file is described there, and nothing is shown.
  const isVariable = /^(?:\$|@|--)/.test(name);
  let place = block.isPrint ? 'unsure' : 'style';
  if (block.isRoot && (name.startsWith('--') || name === 'initial-value')) place = 'definition';
  else if (isVariable) place = block.isTop ? 'variable' : 'unsure';
  const written = source.slice(from + colon + 1, to);
  // Without its texts a list of typefaces is not whole.
  const whole = (isVariable || TYPE_PROPERTY.test(name)) && /["']/.test(written) ? { whole: maskCss(written, { keepTexts: true }) } : {};
  add({ at: at + from + colon + 1, name, value: text.slice(colon + 1), ...whole, place, names: COLOR_PROPERTY.test(name), inside: block.inside });
}

/** Adds every declaration of a style sheet, of nested rules too, or of a `style` attribute. `at` is where the text starts. */
function readCss(add, source, at = 0, isPrint = false) {
  const css = maskCss(source);
  const sheet = { css, source, at };
  const blocks = [{ isTop: true, isRoot: false, isPrint, inside: [] }];
  let [start, depth] = [0, 0];
  for (const { 0: sign, index } of css.matchAll(/[{}();]/g)) {
    if (sign === '(') depth += 1;
    else if (sign === ')') depth = Math.max(0, depth - 1);
    else if (sign !== ';' || !depth) {
      if (sign === '{') blocks.push(openBlock(css.slice(start, index), blocks.at(-1)));
      else addDeclaration(add, sheet, [start, index], blocks.at(-1));
      if (sign === '}' && blocks.length > 1) blocks.pop();
      [start, depth] = [index + 1, 0];
    }
  }
  addDeclaration(add, sheet, [start, css.length], blocks.at(-1));
}

/** The property that a class of Tailwind with a value in brackets sets, or null for one that says nothing here. */
function classProperty(utility, value) {
  if (utility === 'text' && IS_LENGTH.test(value)) return 'font-size';
  if (utility === 'font') return /^(?:(?:number|weight):|\d)/.test(value) ? 'font-weight' : 'font-family';
  if (utility === 'leading') return 'line-height';
  if (TAILWIND_CORNER.test(utility)) return 'border-radius';
  if (TAILWIND_COLOR.test(utility)) return 'color';
  return TAILWIND_SPACE.test(utility) ? 'padding' : null;
}

/**
 * Adds the values that Tailwind classes hold in brackets, such as `bg-[#123456]`. Names such as `bg-red-600` come from its theme. Only
 * those of text sizes and typefaces are added, as they are, because the theme can have others.
 */
function addClasses(add, text, at) {
  for (const { 1: before, 2: utility, 3: value, index } of text.matchAll(/(^|[\s:!"'`])-?([a-z][a-z-]{0,20})-\[([^\]\s]{1,200})\]/g)) {
    const name = classProperty(utility, value);
    if (name) {
      const plain = value.replace(name === 'color' ? /^color:/ : TAILWIND_HINT, '').replaceAll('_', ' ');
      add({ at: at + index + before.length, name, value: plain, place: 'style', names: false, isClass: true });
    }
  }
  for (const { 0: name, index } of text.matchAll(/(?<=^|[\s:!"'`])(?:text-(?:xs|sm|base|lg|[2-9]?xl)|font-(?:sans|serif|mono))(?![\w-])/g)) {
    add({ at: at + index, name: name.startsWith('text') ? 'font-size' : 'font-family', value: name, place: 'style', names: false, isClass: true });
  }
  for (const { 1: name, 2: value, index } of text.matchAll(/(?<=^|[\s:!])\[([a-z-]{1,40}):([^\]\s]{1,200})\]/g)) {
    add({ at: at + index, name, value: value.replaceAll('_', ' '), place: name.startsWith('--') ? 'unsure' : 'style', names: false });
  }
}

// ---- Code and markup

/** A comment, a text or the start of a template. A quote after a backslash, as in `/\"/`, starts no text, so that is a match of its own. */
const LITERAL = /\\[\\"']|\/\*[^]*?(?:\*\/|$)|<!--[^]*?(?:-->|$)|(?<=^|[\s;{}(),>])\/\/[^\n]*|(?<!\w)(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(?<==)"[^"]*"|`/g;
/** A number for type or a corner in an object or an attribute, also as one of two: `fontSize: isBig ? 20 : 14`. */
const TYPE_NUMBER = /(?<![\w$.-])(fontSize|fontWeight|lineHeight|border(?:(?:Top|Bottom)(?:Left|Right)|(?:Start|End)(?:Start|End))?Radius)\s*(?::|=\{)([^,;{}()[\]\n]{1,100})/g;
const QUOTED = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/y;

/** The template that starts at `start`: its end, and the places of the code in it. Null when it has no end. */
function readTemplate(code, start) {
  const open = ['`'];
  const holes = [];
  for (let i = start + 1; i < code.length; i += 1) {
    const sign = code[i];
    if (sign === '\\') i += 1;
    else if (open.at(-1) === '`') {
      if (sign === '`') open.pop();
      else if (sign === '$' && code[i + 1] === '{') {
        if (open.length === 1) holes.push([i, null]);
        open.push('{');
        i += 1;
      }
    } else if (sign === '`' || sign === '{') open.push(sign);
    else if (sign === '}') {
      open.pop();
      if (open.length === 1) holes.at(-1)[1] = i + 1;
    } else if (sign === '"' || sign === "'") {
      QUOTED.lastIndex = i;
      if (QUOTED.test(code)) i = QUOTED.lastIndex - 1;
    }
    if (!open.length) return { end: i + 1, holes };
  }
  return null;
}

/** The code with comments blank and all texts filled with "_", and the list of these texts. */
function readLiterals(code) {
  const literals = [];
  const parts = [];
  let done = 0;
  let hasTemplates = true;
  LITERAL.lastIndex = 0;
  for (let match = LITERAL.exec(code); match; match = LITERAL.exec(code)) {
    const start = match.index;
    let [text] = match;
    if (text[0] === '\\') continue;
    let holes = [];
    if (text === '`') {
      const template = hasTemplates ? readTemplate(code, start) : null;
      hasTemplates = template !== null;
      if (!template) continue;
      holes = template.holes;
      text = code.slice(start, template.end);
    }
    const isText = /^["'`]/.test(text);
    if (isText) literals.push({ start, end: start + text.length, isTemplate: text[0] === '`', holes });
    parts.push(code.slice(done, start), isText ? `${text[0]}${'_'.repeat(text.length - 2)}${text[0]}` : blank(text));
    done = start + text.length;
    LITERAL.lastIndex = done;
  }
  return { masked: parts.join('') + code.slice(done), literals };
}

/** The code with its comments blank and its texts filled up, so that only real elements and calls are left. */
const maskCode = (code) => readLiterals(code).masked;

/** The numbers for type and corners in the code, like the texts that readLiterals gives. */
function readNumbers(masked) {
  return [...masked.matchAll(TYPE_NUMBER)].flatMap(({ 0: match, 1: key, 2: value, index }) => {
    const from = index + match.length - value.length;
    return [...value.matchAll(/(?<=(?:^|[?:])\s*)(?:\d+(?:\.\d+)?|\.\d+)(?=\s*(?:$|:|\/\/|as\b))/g)]
      .map(({ 0: number, index: at }) => ({ start: from + at, end: from + at + number.length, number: { key, isAttribute: match.includes('={') } }));
  });
}

/** The drawings in the code, as {start, end, isLogo}. A logo has colors of its own. */
function findDrawings(code, masked) {
  const drawings = [];
  let depth = 0;
  for (const { 0: tag, index } of masked.matchAll(/<svg\b|<\/svg\s*>/gi)) {
    if (tag[1] !== '/') {
      const nearby = code.slice(Math.max(0, index - LOOK_BACK), index + LOOK_BACK);
      if (!depth) drawings.push({ start: index, end: code.length, isLogo: LOGO.test(nearby) });
      depth += 1;
    } else if (depth) {
      depth -= 1;
      if (!depth) drawings.at(-1).end = index;
    }
  }
  return drawings;
}

/** The end of the code before a bracket in which every field is a style, exactly as in CSS. */
const PLAIN_STYLE = /(?:(?:^|[\s:])style\s*=|\bCSSProperties\b[^=;{}]*=(?:>\s*\(?)?|(?<![\w$.])(?:globalStyle|style|styleVariants|makeStyles|createStyles|createUseStyles)\s*\(|\b(?:StyleSheet|stylex)\.create\s*\(|\bObject\.assign\(\s*[\w.$]+\.style\s*,)\s*$/;
/** The same, where a library may look a word up in a theme first: "white" can be the name of a token. */
const THEMED_STYLE = /(?:(?:^|[\s:])(?:styles|sx|css|[a-z]+Styles?)\s*=|\b(?:css|keyframes)\s*\(|\bstyled(?:\.\w+|\([^()]*\))\s*\(|\bstyled\([^(){}]*,)\s*$/;
/** The end of the code before a bracket or a template in which every text is a list of classes. */
const CLASS_OPENER = /(?:\bclass(?:Names?|:list)?\s*=|[a-z]ClassNames?\s*=|\b(?:cn|cx|clsx|classNames|classnames|cva|tv|twMerge|twJoin)\s*\(|\bclassList\.\w+\s*\(|\btw(?:\.\w+|\([^()]*\))?)\s*$/;
const CLASS_NAME = /(?:^|-|:)class(?:-names?|:list)?$/;
/** What the last `<style>` in the code says about its media. */
const STYLE_MEDIA = /<style\b[^<>]*\bmedia\s*=[\s{"'`]*([^"'`<>{}]*)[^<>]*>?\s*\{?\s*$/i;
const isPrintTag = (code) => isPrintOnly(STYLE_MEDIA.exec(code)?.[1] ?? '');
/** The end of the code before a template that holds CSS. */
const CSS_TAG = /(?:\b(?:css|keyframes|createGlobalStyle|injectGlobal)|\bstyled(?:\.\w+|\([^()]*\))(?:\.\w+\([^()]*\))*(?:<[^`]*>)?|<style[^<>]*>\s*\{)\s*$/;

/** The name that a text belongs to: an attribute, a field or what it is assigned to. `before` is the code up to the text. */
function findKey(before, masked, opener) {
  const direct = /([\w.:@$-]+)\s*=\s*$/.exec(masked);
  if (direct) return { key: direct[1].replace(/^:/, ''), isAttribute: true };
  const field = /^\s*(["']?)([\w-]+)\1\s*:/.exec(before);
  if (field) return { key: field[2], isAttribute: false };
  const assigned = /([\w.:@$-]+)\s*=(?![=>])[^=]*$/.exec(masked);
  if (assigned) return { key: assigned[1], isAttribute: false };
  return { key: opener ?? '', isAttribute: Boolean(opener) };
}

/** The element whose attribute is at the end of this code, as {tag, index}. The name is empty after its `>`. */
function tagBefore(masked) {
  const open = [];
  for (const { 0: sign, 1: tag, index } of masked.matchAll(/<([A-Za-z][\w.-]*)|=>|[{}()[\]>]/g)) {
    if (tag || '{(['.includes(sign)) open.push(tag ? { tag, index } : sign);
    else if (sign === '>' && !'{(['.includes(open.at(-1))) open.pop();
    else if (sign !== '>' && sign !== '=>') while (open.length && !'{(['.includes(open.pop()));
  }
  return open.findLast((one) => !'{(['.includes(one)) ?? { tag: '', index: masked.length };
}

/** How much of an element after an attribute counts. */
const MAX_REST = 300;
/** Whether a class of an icon can be there at all. */
const SAYS_ICON = /icon|emoji|glyph|material-symbols|\b(?:bi|ti|fa[bdlrst]?)\b/i;

/**
 * What the element whose attribute is at the end of this code is: a logo or the sign of a company has its own colors, an icon its own size.
 * `text` is the code with its texts, in which `masked` starts at `from`. The value of the attribute ends at `end`, and `after` is the masked
 * code that follows.
 */
function readElement(masked, { text, from, end, after }) {
  const code = text.slice(from, end + MAX_REST);
  if (!/<[^]*(?:logo|wordmark|icon|mark|button|emoji)|<Fa[A-Z\d]|<i\s/i.test(masked) && !SAYS_ICON.test(code)) return { isOwn: false, isIcon: false };
  const { tag, index } = tagBefore(masked);
  // The classes of the element stand before or after this attribute.
  const [rest] = /^[^<>]*/.exec(after);
  const classes = tag ? [...text.slice(from + index, end + rest.length).matchAll(/\bclass(?:Name)?\s*=\s*(?:\{\s*)?(["'`])([^"'`]*)\1?/g)] : [];
  return { isOwn: LOGO.test(tag) || BRAND.test(cssName(tag)), isIcon: isIconTag(tag) || (tag === 'i' && classes.length > 0) || classes.some(([, , names]) => hasIconClass(names)) };
}

/** The whole text as one color, where the name does not say that it is a style. A number or an address can look the same. */
function isLikelyColor(text, name) {
  const trimmed = text.trim();
  const [color] = findColors(trimmed);
  if (color?.text !== trimmed || NO_STYLE.test(name)) return false;
  if (!trimmed.startsWith('#') || /colou?r|fill|stroke|background|tint|shade/.test(name)) return true;
  return trimmed.length > 5 && !/^#(?:\d+|facade|decade|deface|efface|accede|beaded)$/i.test(trimmed);
}

/** A text with an element in it. */
const MARKUP = /<[a-z][\w-]*[\s>]/i;
/** Where markup is certainly put on the page. Elsewhere it can be an email, a printed page, a sample or what is cleaned first. */
const ON_PAGE = /(?<![\w$])(?:innerHTML|outerHTML|__html)\s*(?:\+?=(?![=>])|:)/g;
/** The end of a statement without a semicolon: a line break with no operator before or after it. */
const LINE_END = /[^\s=+?:&|(,.>{[]\s*?\n\s*(?![\s+.?:&|)])/;

/** Whether what follows this code goes onto the page: a text, or the bracket that the code ends before. */
function isPutOnPage(segment) {
  const last = [...segment.matchAll(ON_PAGE)].at(-1);
  if (!last) return false;
  const rest = segment.slice(last.index + last[0].length);
  return !LINE_END.test(rest) && !/(?<![=!<>])=(?![=>])/.test(rest);
}

/** The same for what stands in the bracket after this code. What a function gets is only shown when it makes a list of markup. */
function isBracketOnPage(bracket, segment, isAbove) {
  if (bracket !== '(') return isAbove || isPutOnPage(segment);
  if (/\binsertAdjacentHTML\s*$/.test(segment)) return true;
  return /(?:(?:^|[^\w$)\]\s])|\breturn|\.(?:map|flatMap))\s*$/.test(segment) && (isAbove || isPutOnPage(segment));
}

/** Passes styles on as ones that may be something else. */
const asUnsure = (add) => (style) => add(style.place === 'style' ? { ...style, place: 'unsure' } : style);
/** Says of the styles of an icon that they are. */
const markIcons = (add, isIcon) => (isIcon ? (style) => add({ ...style, isIcon }) : add);

/** Adds what a text in the code sets. */
function addText(add, content, { at, key, isAttribute, style, isUsed, isClass, isOwn, isIcon, isNumber, isOnPage, isShown, drawing, depth }) {
  if (drawing?.isLogo) return;
  const name = cssName(key);
  const isCanvas = /^(?:fill|stroke)-style$/.test(name);
  const place = drawing || isOwn ? 'unsure' : 'style';
  // A constant can hold other things too, such as a label.
  const isType = TYPE_PROPERTY.test(name);
  const isStyleField = style && (!isUsed || isType || COLOR_PROPERTY.test(name) || SPACE_PROPERTY.test(name));
  const addHere = place === 'style' ? add : asUnsure(add);
  if (MARKUP.test(content)) {
    // The quotes of the text itself have a backslash.
    readCode(isOnPage ? addHere : asUnsure(add), content.replace(/\\(?=["'])/g, ' '), { at, isMarkup: true, isShown, depth: depth + 1 });
    return;
  }
  // Elsewhere it can be a text about classes.
  const isClasses = isClass || CLASS_NAME.test(cssName(key.replace(/:list$/, '')));
  addClasses(isClasses ? markIcons(addHere, isIcon || hasIconClass(content)) : asUnsure(add), content, at);
  if (isType && drawing) return; // The size of a letter in a drawing is a part of the drawing.
  if (name === 'style' || name === 'css-text') {
    const addStyle = markIcons(addHere, isIcon);
    if (/^\s*[{[]/.test(content)) readCode(addStyle, content, { at, style: 'plain', isShown, depth: depth + 1 });
    else readCss(addStyle, content, at);
  } else if (isStyleField || /(?:^|[.:])style[.:][\w-]+$/.test(key) || isCanvas) {
    // A custom property can be a value that the style sheet of the component uses, as in CSS.
    const isProperty = name && !name.startsWith('--');
    const names = (isCanvas || COLOR_PROPERTY.test(name)) && (style === 'themed' ? 'unsure' : true);
    // A theme can have a name like "mono" or 14 for a value of its own.
    const isThemed = isType && style === 'themed' && (isNumber || /^\s*[a-z][\w-]*\s*$/i.test(content));
    markIcons(add, isIcon)({ at, name: name || null, value: content, place: isProperty && !isThemed ? place : 'unsure', names });
  } else if (isType) {
    // The options of a chart or an editor, a canvas, or the property of a component.
    add({ at, name, value: content, place: 'unsure', names: false });
  } else if (name.includes('-') && COLOR_PROPERTY.test(name)) {
    // The field of an object can belong to a theme or to data.
    add({ at, name, value: content, place: isAttribute && !DRAWING_NAME.test(name) ? place : 'unsure', names: false });
  } else if (isAttribute && DRAWING_NAME.test(name)) {
    add({ at, name, value: content, place: 'unsure', names: false });
  } else if (isLikelyColor(content, name)) {
    add({ at, name, value: content, place: 'unsure', names: false });
  }
}

/** Adds what the texts of a template set: a style sheet, markup or a plain text. */
function addTemplate(add, code, { start, end, holes }, { before, at, depth, ...context }) {
  const { key: opener, style, isUsed, isClass, isOwn, isOnPage, isShown } = context;
  let content = code.slice(start + 1, end - 1);
  for (const [from, to] of holes) {
    content = content.slice(0, from - start - 1) + '$'.repeat(to - from) + content.slice(to - start - 1);
  }
  const place = at + start + 1;
  if (CSS_TAG.test(before)) readCss(add, content, place, isPrintTag(code.slice(Math.max(0, start - LOOK_BACK), start)));
  else if (MARKUP.test(content)) readCode(isOnPage ? add : asUnsure(add), content, { at: place, isMarkup: true, isShown, depth: depth + 1 });
  else addText(add, content, { ...context, at: place, depth });
  // A text in a hole belongs to the same property.
  const inherited = { isClass, isOwn, isOnPage, isShown, ...(style && { style, isUsed, opener }) };
  for (const [from, to] of holes) readCode(add, code.slice(from + 2, to - 1), { ...inherited, at: at + from + 2, depth: depth + 1 });
}

/** Reads the `<style>` blocks of markup and gives the rest, with these blocks and all comments blank. */
function takeStyleBlocks(add, source, at) {
  const code = source.replace(/<!--[^]*?(?:-->|$)/g, blank);
  const drawings = partFinder(findDrawings(code, code).map(({ start, end }) => [start, end]));
  // A drawing can bring its own style sheet, as many logos do.
  const parts = [];
  let done = 0;
  const lower = code.toLowerCase();
  for (let start = lower.indexOf('<style'); start >= 0; start = lower.indexOf('<style', done)) {
    const open = lower.indexOf('>', start);
    const end = lower.indexOf('</style', open);
    if (open < 0 || end < 0) break;
    // Sass without braces and Stylus have another grammar.
    const tag = lower.slice(start, open);
    if (!/\blang=["']?(?:sass|styl)/.test(tag)) readCss(drawings(start) ? asUnsure(add) : add, code.slice(open + 1, end), at + open + 1, isPrintTag(tag));
    parts.push(code.slice(done, start), blank(code.slice(start, end)));
    done = end;
  }
  return parts.join('') + code.slice(done);
}

/** What the fields in a bracket are, by the code up to it: "plain" and "themed" styles, or null. */
function styleOf(code) {
  if (PLAIN_STYLE.test(code)) return 'plain';
  return THEMED_STYLE.test(code) ? 'themed' : null;
}

/** A function that says whether a place is in one of these parts. It has to be asked in the order of the places. */
function partFinder(parts) {
  let next = 0;
  return (at) => {
    while (parts[next]?.[1] < at) next += 1;
    return parts[next]?.[0] <= at;
  };
}

/**
 * Adds every style that code or markup sets, with the texts in it. `at` is where the text starts. The other fields say what the
 * code around it is: a `style`, a constant that `isUsed` as one, a list of classes, the sign of a company, the property `opener`, and
 * whether markup in a text goes onto the page. With `isShown` all of it does.
 */
function readCode(add, source, context = {}) {
  const {
    at = 0, isMarkup = false, style = null, isUsed = false, isClass = false, isOwn = false, opener = null, isOnPage = false, isShown = false, depth = 0,
  } = context;
  if (depth > MAX_DEPTH) return;
  const text = isMarkup ? takeStyleBlocks(add, source, at) : source;
  const { masked, literals: texts } = readLiterals(text);
  const numbers = readNumbers(masked);
  const literals = numbers.length ? [...texts, ...numbers].sort((a, b) => a.start - b.start) : texts;
  const drawings = findDrawings(text, masked);
  const before = (index, from = 0) => Math.max(from, index - LOOK_BACK);
  const open = [{ start: 0, style, isClass, isOnPage, opener }];
  const uses = depth ? {} : findUses(text, masked, isMarkup);
  const [inClass, inPlain, inThemed] = [uses.class, uses.plain, uses.themed].map((parts) => partFinder(parts ?? []));
  const signs = masked.matchAll(/[{}()[\],;]/g);
  let sign = signs.next();
  let nextDrawing = 0;

  for (const literal of literals) {
    const { start, end } = literal;
    for (; !sign.done && sign.value.index < start; sign = signs.next()) {
      const { 0: bracket, index } = sign.value;
      if ('{(['.includes(bracket)) {
        const code = masked.slice(before(index), index);
        const opening = bracket === '(' ? `${code}(` : code;
        const above = open.at(-1);
        open.push({
          start: index + 1,
          style: above.style ?? styleOf(opening),
          isClass: above.isClass || CLASS_OPENER.test(opening),
          isOnPage: isBracketOnPage(bracket, masked.slice(before(index, above.start), index), above.isOnPage),
          opener: bracket === '{' ? /([\w.:@-]+)\s*=\s*$/.exec(code)?.[1] ?? null : null,
        });
      } else if (',;'.includes(bracket)) open.at(-1).start = index + 1;
      else if (open.length > 1) open.pop();
    }
    while (drawings[nextDrawing]?.end < start) nextDrawing += 1;
    const drawing = drawings[nextDrawing]?.start < start ? drawings[nextDrawing] : undefined;
    const top = open.at(-1);
    const from = before(start, top.start);
    const segment = masked.slice(from, start);
    // A color that something is compared with is not shown.
    if (/[=!]=\s*$/.test(segment) || /^\s*[=!]==?/.test(masked.slice(end, end + 10))) continue;
    const isStart = from === top.start;
    const isPlain = top.style !== 'plain' && inPlain(start);
    const isThemed = !top.style && inThemed(start);
    const element = readElement(masked.slice(before(start), start), { text, from: before(start), end, after: masked.slice(end, end + MAX_REST) });
    const around = {
      ...findKey(isStart ? text.slice(from, start) : '', segment, top.opener),
      style: isPlain ? 'plain' : top.style ?? (isThemed ? 'themed' : null),
      isUsed: isUsed || isPlain || isThemed,
      isClass: top.isClass || inClass(start),
      isOwn: isOwn || element.isOwn,
      isIcon: element.isIcon,
      isOnPage: isShown || top.isOnPage || isPutOnPage(segment),
      isShown,
      drawing, depth,
    };
    if (literal.number) {
      const { key, isAttribute } = literal.number;
      const unit = /size|radius/i.test(key) ? 'px' : '';
      addText(add, `${text.slice(start, end)}${unit}`, { ...around, key, isAttribute, isNumber: true, style: isAttribute ? null : around.style, at: at + start });
    } else if (literal.isTemplate) addTemplate(add, text, literal, { ...around, before: masked.slice(before(start), start), at });
    else addText(add, text.slice(start + 1, end - 1), { ...around, at: at + start + 1 });
  }
}

// ---- Files

const TOKEN_WORDS = /^(?:tokens?|themes?|colou?rs?|palettes?|variables|vars|tailwind)$/;
const OTHER_WORDS = /^(?:design|dark|light|brand|base|global|semantic|index|config|css|module|\d+)$/;

/** True for a file that is there to hold tokens, by its name or its folder, or because it builds a theme. */
function isTokenFile(file, text) {
  const [name, folder = ''] = file.split('/').reverse();
  const words = name.toLowerCase().split(/[._-]+/).filter(Boolean).slice(0, -1);
  // Palette.tsx is a component, with Palette.css beside it.
  const isComponent = /^[A-Z].*(?<!\.[cm]?[jt]s)$/.test(name) || MARKUP_FILES.includes(path.posix.extname(file));
  const isNamed = !isComponent && [folder.toLowerCase(), ...words].some((word) => TOKEN_WORDS.test(word))
    && words.every((word) => TOKEN_WORDS.test(word) || OTHER_WORDS.test(word));
  return isNamed || (CODE_FILES.includes(path.posix.extname(file))
    && /\b(?:createTheme|extendTheme|createGlobalTheme|createTokens|defineTokens|createSystem|definePreset)\s*\(/.test(text));
}

/** Folders that hold only emails. "emails" alone can be the part of an app that shows them. */
const EMAIL_FOLDER = /(?:^|\/)(?:packages\/emails?|emails\/templates|templates\/emails?|email-templates|server\/(?:[^/]+\/)*emails)\//i;
/** What is imported from packages that make an email, a picture or a PDF of the elements in the file. */
const OFF_PAGE_IMPORT = /\bimport\s+(?!type\b)([^;"']{0,1000}?)\bfrom\s*["'](?:(@react-email\/[^"']+|next\/og|@vercel\/og|satori)|@react-pdf\/renderer)["']/g;

/**
 * True for code that makes an email, a PDF or a picture. No variable of the page works there. A page that only offers one for download is
 * a page.
 */
function isOffPage(file, text) {
  if (EMAIL_FOLDER.test(file)) return true;
  if ([...text.matchAll(OFF_PAGE_IMPORT)].some(([, names, always]) => always || /(?<!\btype\s+)\b(?:Document|Page|StyleSheet)\b/.test(names))) return true;
  return [...text.matchAll(/\brenderToStaticMarkup\(\s*<([A-Z]\w*)/g)]
    .some(([, name]) => new RegExp(`\\b(?:function|const|let|var|class)\\s+${name}\\b`).test(text));
}

/** True for tests, stories and sample data: nobody uses them. */
const isTestFile = (file) => /\.(?:test|spec|stories|story|cy)\.[^/]+$|(?:^|\/)(?:__\w+__|tests?|e2e|cypress|fixtures|\.storybook)\//i.test(file);

/**
 * Every place in a file that sets how something looks, as [{at, name, value, place, names, inside, whole, isClass, isIcon}]:
 *
 * - `at`: where the value starts in the text, or at most a few characters before
 * - `name`: the CSS property, or null
 * - `names`: whether a word such as "white" in the value is a color, or "unsure" where it can be the name of a token
 * - `place`: `style` when it is certainly shown like this, `unsure` when it may be something else, `variable` for a variable of
 *   Sass or Less at the top of a file, and `definition` for the value of a token
 * - `inside`: what stands before the blocks around a declaration of CSS, from the outside in. Elsewhere it is not there
 * - `whole`: the value with its quoted texts, where it is about type in CSS and has some
 * - `isClass` and `isIcon`: that it is a class of Tailwind, and that it belongs to an icon
 *
 * `isShown` says that people see the file, also where its name or folder looks like a test: a prototype.
 * Empty for a test, a drawing (`.svg`), a kind of file that it does not know, and Sass without braces.
 */
function findStyles(file, text, { isShown = false } = {}) {
  const kind = path.posix.extname(file).toLowerCase();
  const styles = [];
  if (!isShown && isTestFile(file)) return styles;
  const keep = (style) => { if (!IS_MASK.test(style.name ?? '')) styles.push(style); };
  const add = !isShown && isOffPage(file, text) ? asUnsure(keep) : keep;
  const isLogo = LOGO.test(path.posix.basename(file));
  if (STYLE_FILES.includes(kind)) readCss(add, text, 0, /(?:^|[/._-])print\.\w+$/i.test(file));
  else if (CODE_FILES.includes(kind) || MARKUP_FILES.includes(kind)) {
    readCode((style) => { if (!isLogo || style.place === 'style') add(style); }, text, { isMarkup: MARKUP_FILES.includes(kind), isShown });
  }
  return styles.sort((a, b) => a.at - b.at);
}

module.exports = { findStyles, isIconClass, isOffPage, isRoot, isTestFile, isTokenFile, maskCode, maskCss };
