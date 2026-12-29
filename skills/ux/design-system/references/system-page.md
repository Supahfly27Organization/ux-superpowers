# The page with the whole system

`docs/ux-superpowers/project/system.html` is what the next session sees of the look. Whoever designs a screen in two months opens it, takes the parts
and builds with them. A part that is not on it gets invented a second time.

The format, and what `ux lint project` asks for: "The page `system.html`" in step 2 of
[file formats](../../../orchestration/using-ux-superpowers/references/file-formats.md#2-describe-what-all-features-share).

## Make it

1. Main session: `ux render project` makes the page with all tokens. An agent without a shell writes the page itself, and the main session fills in the
   tokens. It starts like this, with **nothing between the two marks**, and everything else comes below them:

   ```html
   <!doctype html>
   <html lang="en">
   <meta charset="utf-8">
   <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; base-uri 'none'; form-action 'none'">
   <meta name="viewport" content="width=device-width, initial-scale=1">
   <title>The system: tokens and components</title>
   <body>
   <!-- ux:tokens -->
   <!-- /ux:tokens -->
   ```

2. Directly after the tokens stands one `<style>` for what holds everywhere: typeface, text color and ground of `body`, headings, links, focus.
3. Then one entry for each component. Of a system that was collected from existing code, show the components that the next part of the product
   uses. The others come with the parts that need them. Besides controls, these are parts too, and they drift apart first: the header of the app, the head of a page,
   a table with its way of sorting, a row of filters, what stands there when a list is empty, a message, a date and an amount.
4. Real content, with the longest name that can occur. A table has enough rows to show its rhythm.
5. Classes, not elements: a rule for `table` or `button` changes the other entries as well. Names with `ux-` belong to the list of tokens.
6. Look at it, narrow and wide. Do the parts look like one product beside each other? Does each state look different from the one before it?
   The page forbids scripts, so `addScriptTag` of Playwright fails on it, unless the context has `bypassCSP: true`. Pictures, `evaluate` and
   `@axe-core/playwright` need nothing.

## Use it

A prototype takes the `<style>` and the markup of an entry as they are, and changes only the content. Never write a similar one from memory. The words
that every screen shares, such as "Nothing here yet" or the form of a date, are part of the component.

## Add to it

1. Try the parts that are there, also with other content and in another variant.
2. If one nearly does, extend it with a variant or a state: other content in it, another arrangement. It keeps its ID, and its entry gets one more example.
   What the variant does not need to change stays: type, distances, lines, corners, where a press leads.
   - **The screens that use the part reopen, and that is meant:** somebody has to see that they still fit. Say so to the person: also if nothing changed
     there, they sign the `structure` of each feature again, and its `design` if that was signed. An agent signs the `handoff`
     again. It is no reason for a part of your own.
   - A `CMP` node of a feature that names a shared part in its `deps` and gives the inside of it other distances or another arrangement is a second one of it. Only what
     stands around or beside a shared part belongs to the feature.
   - **What people do with it decides.** The same job is a variant, also with other content: a list of plays and one of actors. Another job is a new part, even if it looks
     alike: choosing one evening, and comparing two.
3. If none does, add a node to `components.json` and an entry **at the end of the page**. Its first paragraph says why the others do not do. The person
   who signs reads it there.
4. Leave the other entries and the order alone. Then the diff shows the new block and nothing else.

A change of the page reopens `foundation`. So collect what a part of the product needs before its `structure` is signed.

## An entry

The ticket counter of a small theater, from the [example](example.md). Refunds were there first, exchanges came later and brought this one:

```html
<section id="CMP-swap-d5pk">
<h2>Exchange, two evenings side by side</h2>
<p>Shows what somebody gives back and what they get. Why new: the date field holds one evening, and an exchange is checked by comparing two.
In the code: not yet.</p>
<style>
.swap { color: var(--ink); display: grid; gap: var(--space-3); }
.swap p { margin: 0; }
.swap .swap-evening { border-top: var(--line) solid var(--ink); padding-top: var(--space-2); }
.swap .is-gone { color: var(--faded); text-decoration: line-through; }
@container (min-width: 40rem) { .swap { grid-template-columns: 1fr 1fr; } }
</style>
<div data-show-state="default" data-show-width="narrow">
  <div class="swap">
    <p class="swap-evening">Gives back: The Cherry Orchard, Friday 12 June, row 4, seats 11 and 12</p>
    <p class="swap-evening">Gets: The Cherry Orchard, Sunday 14 June, row 9, seats 3 and 4</p>
  </div>
</div>
<div data-show-state="default" data-show-width="wide">
  <div class="swap">
    <p class="swap-evening">Gives back: The Cherry Orchard, Friday 12 June, row 4, seats 11 and 12</p>
    <p class="swap-evening">Gets: The Cherry Orchard, Sunday 14 June, row 9, seats 3 and 4</p>
  </div>
</div>
<div data-show-state="seats gone">
  <div class="swap">
    <p class="swap-evening">Gives back: The Cherry Orchard, Friday 12 June, row 4, seats 11 and 12</p>
    <p class="swap-evening is-gone">Sunday 14 June, row 9, seats 3 and 4</p>
    <p>Somebody bought these seats a moment ago. Choose others for Sunday.</p>
  </div>
</div>
</section>
```

Its node: `"states": ["default", "seats gone"], "widths": ["narrow", "wide"]`.
