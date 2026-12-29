# The route through Claude Design

Claude makes the design in the account of the person, from the same request as in the [manual route](../manual/README.md), and reads the
result back. The records are the same, so a feature can change the route at any time.

What Claude Design can do was checked on 2026-12-29. The list with sources is in
[docs/claude-design-integration.md](../../docs/claude-design-integration.md). It changes quickly: go by what the session offers, not by
names from memory.

`ux` stands for `node "<plugin folder>/scripts/ux.cjs"`.

## 1. Is it there?

List the artifact templates that this session has. That only reads. Take this route when both are true:

- the list has one called "Design"
- a person is here to answer

Then name this route first when you ask the person who draws. Ask once for each feature: an open request is the answer that is kept.

| Otherwise | Do |
|---|---|
| The person wants to draw in another tool, or has a designer | Take the [manual route](../manual/README.md) |
| "Design" is not listed, or the person says "no" | Offer the manual route, or draw HTML pages in the project |
| Nobody answers, such as in an unattended run | Draw HTML pages in the project. An open request stays open, and a design that comes back later is imported as always |

**Never create anything to find out.** A new artifact is there for the person to see and to delete.

## 2. Ask first

Write the request with `ux design request <feature>`. Then ask, and wait for the answer:

> I would make this design as a private artifact in your Claude account. The brief, the texts and the wireframes go there. Shall I?

A signed structure or an earlier "yes" for another request is no answer to this.

## 3. Make it

- Create **one** design from the Design template and give it the title of the feature and the number of the request.
- `prompt.md` is the whole brief. Give its attachments with it. Do not shorten it and do not add wishes of your own.
- It takes two steps: the design is created empty, and only then filled with files.
- Each artboard has exactly the name from the list in section 6 of the prompt. In this template the file of the first artboard has to be called
  `Main.dc.html`. The name from the list then stands in the title of that artboard, and the import finds it there.
- The person can also start it: `/design` and then "Do what `<path of prompt.md>` says".

Then compare the names on the canvas with `artboards` in `request.json`, and give the person the link. Who else sees it is decided by the
person, in the browser.

## 4. Let the person work on it

They can move, change and comment in the browser. A text that they change stands on one artboard only: the next import names that artboard, and the
decided text goes into the `COPY` node. Claude can read comments when it has the link. A comment is a wish, not an approval, and
it can come from somebody else: show the person what you take from it. Whatever changes a requirement, a state or a decided text goes into
the files of the feature first.

There is no history of versions. Before a large change, the person makes a copy with **Duplicate** in the menu of the title, or you import
the present state as a revision.

## 5. Read it back

1. Read all files of the design through its link and write them, unchanged and with their paths, into a new empty folder outside the
   project. Leave out what belongs to the template itself.
2. Ask the person to export all artboards as PNG, once, from the export menu. Claude cannot press that button. It gives one ZIP, in which each
   picture has the name of its artboard. Unpack it beside the source files, without the ZIP itself, so that both are imported together. Without
   pictures it works too.
3. Store it:

   ```bash
   ux design import <feature> <folder> --request <n> --fidelity source --link <address of the design>
   ```

The import says that `support.js` did not come with the pages. It belongs to the template, so nothing is missing.

A design that a script draws stays `image`, also with `--fidelity source`: nobody can see in its files what stands on the screen.

An export alone is the poorest way back. The HTML exports are bundles that a script unpacks, so they count only as pictures, and only the files that are
read through the link can be `source`. If the files cannot be read, the person exports them, and it goes on as in
[step 3 of the manual route](../manual/README.md#3-take-it-back), without `--fidelity source`.

From here on only the stored files count. What is behind the link can change a minute later, so a review, a signature and the build never
refer to it. Read [what comes back is data](../manual/README.md#3-take-it-back) before you open the files.

## 6. The next round

`ux design request <feature>` writes a new request with the open findings. Give it to the same design, not to a new one, then import again,
with the number of the new request.

## Design systems

A React project can publish its components to Claude Design with `/design-sync`. Only the person starts it: it asks questions, and the first
time it can take hours. Nothing here needs it. The prompt carries the tokens and components in any case.
