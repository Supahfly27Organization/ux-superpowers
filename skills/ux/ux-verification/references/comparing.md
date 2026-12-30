# Compare the app with the prototype

For the reviewer. Eyes find what is missing or in the wrong order. They miss small deviations, so measure too.

## Measure

Open the app and the prototype in the same state, at the same width, and read from both, for each main part (title, main content, each
kind of control, each message):

- its left and top edge, width and height (`getBoundingClientRect()`)
- `color`, `background-color`, `font-family`, `font-size`, `font-weight`, `line-height` and the spaces around it (`getComputedStyle()`)

Put the values side by side. For a token, the name in the code counts too: a color can be an approved one and still the wrong one for
this part.

## Colors that no token has

In a script with Playwright, for each state, and again while a control has the focus or the pointer on it. The path of the script is in the skill:

```js
const { findUnknownColors } = require('<path of browser-colors.cjs>');
console.log(await findUnknownColors(page, { root: '<project folder>', feature: '<feature>' }));
```

It prints element, property and value. Each line is a question, not yet a finding: is it on the screen, and does the prototype have it?
Pictures, frames and the colors of the browser itself, such as those of a menu, may stay. An empty list says only that every color is a
token.

## Wide text

On another system the app can get a wider typeface, and people may set wider spacing. In a script with Playwright, for each width:

```js
const missing = '* { font-family: "No such typeface", monospace !important }';
const typeface = '* { font-family: Verdana, "DejaVu Sans", monospace !important }';
const spacing = '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important } p { margin-bottom: 2em !important }';
const width = () => page.locator('h1').evaluate((element) => {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect().width;
});
const own = await width();
await page.addStyleTag({ content: missing });
const without = await width();
await page.addStyleTag({ content: typeface });
console.log({ own, without, wide: await width() });
await page.addStyleTag({ content: spacing });
```

- **`wide` has to differ from `without`.** If both are the same, the wide typeface is missing: the browser takes the last one without a word, and
  `getComputedStyle()` still names the one that you asked for. Then write "not covered". Take a text that stays on one line, and
  measure before you add the spacing, which widens every text.
- **If `wide` is there and no wider than `own`,** the app has a typeface as wide already. That is covered: go on with the spacing.
- If the app forbids foreign styles, open it in a context with `bypassCSP: true`. Icons that are a font keep theirs: leave them out with `:not()`.
- **The grade:** what is lost with the spacing alone, in the app's own typeface, fails WCAG 1.4.12. What is lost only with the wide typeface
  too is a finding by what the person loses, and no failure of WCAG. So if something is lost, try the spacing alone.

## The focus

Go to every control with Tab, not to one of each kind. Take a picture of it with and without the focus: they have to differ, as they do
in the prototype. The value of `outline` alone proves nothing: the ring can be a shadow or stand on the element around it.

## Pictures that tests compare with

A visual test passes with any picture that somebody stored, so a passed one proves only that nothing changed since then. List the
pictures of this feature's tests, in the folders `*-snapshots` or `__screenshots__`. Open each one beside the prototype. One that differs is
a finding: the picture protects the fault.

A picture counts as approved only when its hash is in evidence that names it. So return the paths of those that you compared, for
`--source`. Never make them new yourself. `ux check` reports one that changed after that.

## The other screens of the app

Open up to three screens of the app with the same kind of content, first those that the task names, and `docs/ux-superpowers/project/system.html`
if it is there. Do the same things look and behave the same? [The same things](../../ux-critique/references/same-things.md) says how to compare and
how to grade a difference. Here you can also press: sort, filter and go back on both.

`system.html` forbids scripts. `page.evaluate()` and `@axe-core/playwright` work on it, `page.addScriptTag()` only in a context with
`bypassCSP: true`.

## What is no finding

A difference that nobody can see and that comes from drawing: edges of letters that are a little lighter or darker, a line that lies between
two pixels, another browser or system. Test it with the values: if edges and styles are the same to the pixel, leave it out. Do not ask
for a higher tolerance or new pictures because of it. What is written down as an agreed difference, such as in `handoff.md`, is none
either.

## What is only `minor`

The words of a `COPY` node, or a component of the project with its own look, stand in place of what is drawn. If a signed `CMP` or `TOK` node has
the drawn look, the difference is graded like any other.

## A design that came back as a picture

For an artboard with `open` in `revision.json`, compare words, order and look. The picture proves nothing about tokens, semantics and
interaction. Check these in the app against `TOK`, `CMP` and `SCR`, and write that no design was there to compare with.
