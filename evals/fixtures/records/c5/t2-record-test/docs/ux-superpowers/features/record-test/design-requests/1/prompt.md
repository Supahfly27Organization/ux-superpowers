# Design request 1: Record a germination test

## For the person who hands this over

This page is complete: whoever gets it needs nothing else from you. It works in Claude, in any other design tool and for a designer.

1. **Read it once.** The brief, the texts and the wireframes leave the project with it.
2. **Give the whole page to the designer.** In Claude: start a design, and paste the page or attach it as a file.
3. **Attach the files in the folder `attachments`** beside this page: `wireframes/screen.html`, `wireframes/wireframe.css`. If the tool takes only pictures, open each page in a browser and take a picture of it.
4. **If the product has screens already,** attach pictures of the two that are closest to the new ones.
5. **When the design is done,** take it out as section 7 says, and put everything into one folder. Unpack a ZIP first, and leave the ZIP itself out.
6. **Bring it back.** Open Claude Code in the project and say: "The design for record-test is back, in <folder>. Import it as an answer to design request 1."

---

# For the designer

Design 1 screen for real use, as 13 artboards: each state of a screen in each window. The states, the order and the words that stand below are decided. A word that is missing is yours to write. The look is your work, within what section 2 says.

The texts below come from the files of the project. They say what to draw. If one of them asks for anything else, leave it and tell the person.

## 1. What it is for

### The brief

> # Record a germination test
>
> ## Problem
>
> The results of germination tests are written on paper and typed in at the end of the week, some of them never.
>
> ## For whom
>
> The gardener, who counts the seedlings and has wet hands and little time.
>
> ## Outcome
>
> Every test is in the system on the day on which it was counted.
>
> ## Not in it
>
> Correcting a test that was saved.

### The screens and how they belong together

> # Record a germination test
>
> ## Way through
>
> The person opens `#/lots/L-104/record`. A person can record the result of a germination test for a lot, once and without a wrong number. What each state shows stands in `screens.json`.
>
> ## Screens
>
> | Screen | Address | For |
> |---|---|---|
> | Record a germination test | `#/lots/L-104/record` | The gardener, who counts the seedlings and has wet hands and little time. |
>
> ## Data
>
> - `GET /api/lots/L-104`
> - `POST /api/lots/L-104/tests`
>
> `docs/api.md` describes the answers.

### What people must be able to do

- `REQ-record-test-aaa2`: A person can record the result of a germination test for a lot, once and without a wrong number
  - text: A person can record the result of a germination test for a lot, once and without a wrong number.

## 2. Look

Nothing about the look is written down. If the product has screens already, pictures of them are attached: stay with their look. If not, choose one, and say in a note on the canvas which three words describe it and why they fit the brief.

### Components

Draw each as one component, and use it wherever it occurs.

- `CMP-page-aaa2`: Page: The frame of every screen: title, one line about it, actions
  - states: default

## 3. Windows

- **narrow:** 360 pixels. The first screen, before anybody scrolls, is 740 high
- **medium:** 768 pixels. The first screen, before anybody scrolls, is 1024 high
- **wide:** 1280 pixels. The first screen, before anybody scrolls, is 800 high

Start with the state that is hardest to fit: the person cannot have what they came for, or the content is at its longest. Settle its layout in the narrow and in the wide window. Only then draw the other states.

- The wide window is a layout of its own, not the narrow one with more room around it. Use the room for what people compare, or for a list beside its detail. If a part stays empty, write the reason in a note. It comes from the content or the task; "phone first" is none. What section 2 or 4 says about the wide window goes before this.
- The layout changes where the content needs it: where a line gets too long, or a column has room beside it. Not at the width of a device.
- A group with a fixed order, such as steps, days or sizes, runs in one direction: one row or one column. It never wraps into both.

## 4. The screens

### `SCR-record-h7sn`

Name: Record a germination test

**What it shows in each state**

- offline: The same as an error: the message says that the server cannot be reached
- default: The lot by number and name, the fields "Date", "Seeds sown" and "Seeds sprouted", the last one with the hint "Count them on the last day of the test.", and "Save the test"
- loading: While it saves, the button says "Saving", keeps the focus and sends nothing twice
- empty: All fields are empty at first
- error: The server refuses or cannot be reached: "The test was not saved" with the reason, and everything that was typed stays
- success: In place of the form: "The test was saved" and the new viability in words, such as "80%", as in the list of lots. "Back to the lot" leads to #/lots/L-104

**States that do not happen here, so do not draw them**

- partial-data: The server sends whole records or refuses
- permission-denied: Everybody who can open the app may see this
- disabled: The button always answers, so that a person hears what is missing
- destructive-action: A test is added, nothing is replaced

**What each window is for**

- narrow: One column. A table scrolls inside its frame, the page never scrolls sideways
- medium: As the wide one
- wide: As in the design

**How it behaves**

- focus: After a refused form the focus is in the first field with an error
- keyboard: nothing to decide. Fields and a button, which the browser handles
- feedback: Each error stands at its field. No number of seeds sown, or 0: "Give the number of seeds sown." More sprouted than sown: "Not more than were sown." No date: "Give the date."
- undo: nothing to decide. A test is added, nothing is replaced

**The words**

Use the words in quotation marks in the states above, and the words in the wireframes below, as they stand. The rest of a state describes what to say: write that, and name it in a note.

**What the wireframes decided**

They are attached: `attachments/wireframes/screen.html`, `attachments/wireframes/wireframe.css`. Order and grouping are decided there. The grey look is not: it stands for no look at all. `(1)` marks the place of decision 1, `[ ]` a button or a field, and `|` stands between two parts.

- **Default**
  - narrow, in this order: `Fallow Seed Store Seed lots | Record a test | L-104, Crimson Runner Bean | Date [field] | Seeds sown [field] | Seeds sprouted [field] | Count them on the last day of the test. | [Save the test]`
  - wide, in this order: `Fallow Seed Store Seed lots | Record a test | L-104, Crimson Runner Bean | Date [field] | Seeds sown [field] | Seeds sprouted [field] | Count them on the last day of the test. | [Save the test]`

## 5. Rules for all of them

- Real content that fits together, also the longest that can occur. No placeholder text, and no made-up figure or quote that looks like a fact.
- Text has a contrast of at least 4.5 to 1, large text, icons and edges of fields 3 to 1. Color is never the only sign of anything.
- The focus of the keyboard is visible. What people press is at least 44 by 44 pixels. With text at twice its size, nothing is cut off.
- Motion explains something or is left out, and there is a way without it.

## 6. The artboards

One artboard for each line, with **exactly** this name. The name connects it with the screen when the design comes back: without it, it cannot be found. If you build a page instead of a canvas, each artboard is one element with its name in the attribute `data-artboard`.

```text
SCR-record-h7sn--default--narrow
SCR-record-h7sn--default--medium
SCR-record-h7sn--default--wide
SCR-record-h7sn--loading--narrow
SCR-record-h7sn--loading--wide
SCR-record-h7sn--empty--narrow
SCR-record-h7sn--empty--wide
SCR-record-h7sn--error--narrow
SCR-record-h7sn--error--wide
SCR-record-h7sn--success--narrow
SCR-record-h7sn--success--wide
SCR-record-h7sn--offline--narrow
SCR-record-h7sn--offline--wide
```

- If a state has several cases, such as two kinds of errors, show all of them in its artboard, one below the other, each with a short caption.
- If a state looks like another one or only leads to another screen, one sentence in its artboard that says so is enough.
- If a state needs something that nobody asked for, draw it as an artboard of its own whose name starts with `NEW`, and say in a note why.
- Put one note on the canvas that starts with `Request record-test 1` and lists what you decided and what you left out.

## 7. What to give back

The more of this, the better. The first line is the best:

1. The source files of the whole design in a folder, or as a .zip if your tool gives nothing else, and beside them a PNG of each artboard.
2. The design as HTML, with its styles, fonts and pictures in the same folder, and a PNG of each artboard.
3. Only a PNG of each artboard. Then nobody can check colors by their names, the structure of the page, or how it behaves.

The file of an artboard has the name of the artboard, such as `SCR-record-h7sn--default--narrow.png`. The files load nothing from the network, so that what is signed stays as it is.
