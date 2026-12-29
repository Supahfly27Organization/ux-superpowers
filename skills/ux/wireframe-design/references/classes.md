# The frame of a page and its classes

Everything that a wireframe can look like is in `wireframe.css`. A class that is not in these tables does nothing, and `ux lint` names it.

## The frame

```text
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=1400">
<title>Wireframe: name of the screen</title>
<link rel="stylesheet" href="wireframe.css">

<h1>Name of the screen <span class="id">ID of the SCR node</span></h1>

<section class="view">
  <h2>Name of the state: what is special about it</h2>
  <div class="window" data-window="narrow"> … </div>
  <div class="window" data-window="wide"> … </div>
  <ol class="notes">
    <li>Why the first decision was made</li>
  </ol>
</section>
```

`lang` is the language of the texts. A window is 360 (`narrow`), 768 (`medium`) or 1280 pixels (`wide`) wide, and writes that above itself. It
is at least as high as a first screen, and a line at its side shows where the person has to scroll.

| Class | For |
|---|---|
| `.view` | One state of the screen, with its windows and notes |
| `.window` | One window. Needs `data-window` |
| `.part` | With `.window`: only a part of the screen, so not a whole screen high |
| `.id` | The ID behind the name of the screen |
| `.notes` | The list of the notes of a view |
| `.n` | The number of a note, at the place that it is about: `<b class="n">1</b>` |

## Areas

A window is a column: a `.bar`, a `.body`, and if needed a `.foot`.

| Class | For |
|---|---|
| `.bar` | A row across the window: header, menu, filters |
| `.foot` | With `.bar`: a row at the foot of the window |
| `.stays` | With `.bar` and `.foot`: stays at the lower edge of the screen while the person scrolls, and covers what is there. In a `.part` it stands at the end |
| `.body` | The content, with its margins |
| `.stack` | Things below each other that belong together |
| `.row` | Things beside each other that may wrap |
| `.push` | In a `.row` or `.bar`: moves this and all after it to the right |
| `.cols-2`, `.cols-3`, `.cols-4` | Columns of the same width. They never collapse: in a narrow window, leave them out |
| `.list-detail` | Two columns, the right one wider: a list and its detail, or a form and a table |
| `.side-main` | Two columns: a small one on the left, such as filters |
| `.main-side` | Two columns: a small one on the right, such as a summary |
| `.measure` | A column that stays narrow on purpose |
| `.box` | A frame around what belongs together |
| `.fill` | A grey ground for it |
| `.same` | A part of an existing screen that does not change. Write its name into it |
| `.image` | A picture, map or chart: write what it shows into it |

## Text, lists and tables

`<h1>` to `<h4>`, `<p>`, `<a>`, `<hr>`, `<table>` and `<details>` need no class.

| Class | For |
|---|---|
| `.big` | The one answer that the person came for |
| `.strong` | What stands out in its line |
| `.quiet` | What matters less |
| `.small` | Small print |
| `.keep` | A short value that must not break, such as a day or a number |
| `.list` | `<ul class="list">`: rows with a line between them |
| `.num` | A table cell with a number |
| `.tag` | A short mark, such as a state in a row |

## Controls and messages

Real elements, each field inside its `<label>`. `disabled` looks switched off, `aria-invalid="true"` wrong, and `aria-current="page"`,
`aria-selected="true"` or `aria-pressed="true"` chosen.

| Class | For |
|---|---|
| `.primary` | The one main action of a window |
| `.focus` | Where the focus is in this state |
| `.message` | A message of the screen |
| `.problem` | The text of a mistake, at its field |
| `.scrim` | Directly in the window, as its last child: darkens the first screen and centers what is in it. In a `.part` it stands below the rest |
| `.dialog` | In a `.scrim`: a question above the screen |
