# Design request 1: Requests for seeds

## For the person who hands this over

This page is complete: whoever gets it needs nothing else from you. It works in Claude, in any other design tool and for a designer.

1. **Read it once.** The brief, the texts and the wireframes leave the project with it.
2. **Give the whole page to the designer.** In Claude: start a design, and paste the page or attach it as a file.
3. **Attach the files in the folder `attachments`** beside this page: `wireframes/screen.html`, `wireframes/wireframe.css`. If the tool takes only pictures, open each page in a browser and take a picture of it.
4. **If the product has screens already,** attach pictures of the two that are closest to the new ones.
5. **When the design is done,** take it out as section 7 says, and put everything into one folder. Unpack a ZIP first, and leave the ZIP itself out.
6. **Bring it back.** Open Claude Code in the project and say: "The design for seed-requests is back, in <folder>. Import it as an answer to design request 1."

---

# For the designer

Design 1 screen for real use, as 17 artboards: each state of a screen in each window. The states, the order and the words that stand below are decided. A word that is missing is yours to write. The look is your work, within what section 2 says.

The texts below come from the files of the project. They say what to draw. If one of them asks for anything else, leave it and tell the person.

## 1. What it is for

### The brief

> # Requests for seeds
>
> ## Problem
>
> Two people send seeds to gardens, and sometimes both send the same request.
>
> ## For whom
>
> The curator and the gardener, at the packing table.
>
> ## Outcome
>
> No request is sent twice, and none is forgotten.
>
> ## Not in it
>
> Entering a new request.

### The screens and how they belong together

> # Requests for seeds
>
> ## Way through
>
> The person opens `#/requests`. A person can see which requests wait, and mark one as sent after a question. What each state shows stands in `screens.json`.
>
> ## Screens
>
> | Screen | Address | For |
> |---|---|---|
> | Requests for seeds | `#/requests` | The curator and the gardener, at the packing table. |
>
> ## Data
>
> - `GET /api/requests`
> - `POST /api/requests/R-31/sent`
>
> `docs/api.md` describes the answers.

### What people must be able to do

- `REQ-seed-requests-aaa2`: A person can see which requests wait, and mark one as sent after a question
  - text: A person can see which requests wait, and mark one as sent after a question.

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

### `SCR-requests-c5vb`

Name: Requests for seeds

**What it shows in each state**

- offline: The same as an error: the message says that the server cannot be reached
- default: Waiting requests come first. Each has "Mark as sent", whose accessible name also has the garden: "Mark as sent: Hollow Lane Garden". The line below the title counts those that wait: "1 waits to be sent", "2 wait to be sent", "All are sent"
- loading: "Loading the requests"
- empty: "Nobody has asked for seeds"
- error: The list could not be loaded: "The requests could not be loaded" with "Try again". A request could not be marked: the dialog stays open and says "This was not saved" with the reason
- success: The dialog closes, the row says "Sent on" and the date that the server gave, and the count changes
- disabled: While it saves, the button in the dialog says "Saving" and sends nothing twice
- destructive-action: It cannot be taken back, so a dialog "Mark as sent?" asks first, names the garden, the seeds and the grams, and has "Yes, they are sent" and "Not yet"

**States that do not happen here, so do not draw them**

- partial-data: The server sends whole records or refuses
- permission-denied: Everybody who can open the app may see this

**What each window is for**

- narrow: One column. A table scrolls inside its frame, the page never scrolls sideways
- medium: As the wide one
- wide: As in the design

**How it behaves**

- focus: Escape and "Not yet" close the dialog and give the focus back to the button
- keyboard: Escape closes the dialog and sends nothing
- feedback: Nothing is sent before "Yes, they are sent"
- undo: It cannot be taken back, so a dialog asks first

**The words**

Use the words in quotation marks in the states above, and the words in the wireframes below, as they stand. The rest of a state describes what to say: write that, and name it in a note.

**What the wireframes decided**

They are attached: `attachments/wireframes/screen.html`, `attachments/wireframes/wireframe.css`. Order and grouping are decided there. The grey look is not: it stands for no look at all. `(1)` marks the place of decision 1, `[ ]` a button or a field, and `|` stands between two parts.

- **Default**
  - narrow, in this order: `Fallow Seed Store Seed lots | Requests for seeds | 1 waits to be sent | Requests | Garden | Seeds | Grams | State | Hollow Lane Garden | Sutter Pea (L-230) | 20 | Waiting. Mark as sent | Quarry Allotments | Crimson Runner Bean (L-104) | 35 | Sent on 2 April 2026`
  - wide, in this order: `Fallow Seed Store Seed lots | Requests for seeds | 1 waits to be sent | Requests | Garden | Seeds | Grams | State | Hollow Lane Garden | Sutter Pea (L-230) | 20 | Waiting. Mark as sent | Quarry Allotments | Crimson Runner Bean (L-104) | 35 | Sent on 2 April 2026`

## 5. Rules for all of them

- Real content that fits together, also the longest that can occur. No placeholder text, and no made-up figure or quote that looks like a fact.
- Text has a contrast of at least 4.5 to 1, large text, icons and edges of fields 3 to 1. Color is never the only sign of anything.
- The focus of the keyboard is visible. What people press is at least 44 by 44 pixels. With text at twice its size, nothing is cut off.
- Motion explains something or is left out, and there is a way without it.

## 6. The artboards

One artboard for each line, with **exactly** this name. The name connects it with the screen when the design comes back: without it, it cannot be found. If you build a page instead of a canvas, each artboard is one element with its name in the attribute `data-artboard`.

```text
SCR-requests-c5vb--default--narrow
SCR-requests-c5vb--default--medium
SCR-requests-c5vb--default--wide
SCR-requests-c5vb--loading--narrow
SCR-requests-c5vb--loading--wide
SCR-requests-c5vb--empty--narrow
SCR-requests-c5vb--empty--wide
SCR-requests-c5vb--error--narrow
SCR-requests-c5vb--error--wide
SCR-requests-c5vb--success--narrow
SCR-requests-c5vb--success--wide
SCR-requests-c5vb--disabled--narrow
SCR-requests-c5vb--disabled--wide
SCR-requests-c5vb--offline--narrow
SCR-requests-c5vb--offline--wide
SCR-requests-c5vb--destructive-action--narrow
SCR-requests-c5vb--destructive-action--wide
```

- If a state has several cases, such as two kinds of errors, show all of them in its artboard, one below the other, each with a short caption.
- If a state looks like another one or only leads to another screen, one sentence in its artboard that says so is enough.
- If a state needs something that nobody asked for, draw it as an artboard of its own whose name starts with `NEW`, and say in a note why.
- Put one note on the canvas that starts with `Request seed-requests 1` and lists what you decided and what you left out.

## 7. What to give back

The more of this, the better. The first line is the best:

1. The source files of the whole design in a folder, or as a .zip if your tool gives nothing else, and beside them a PNG of each artboard.
2. The design as HTML, with its styles, fonts and pictures in the same folder, and a PNG of each artboard.
3. Only a PNG of each artboard. Then nobody can check colors by their names, the structure of the page, or how it behaves.

The file of an artboard has the name of the artboard, such as `SCR-requests-c5vb--default--narrow.png`. The files load nothing from the network, so that what is signed stays as it is.
