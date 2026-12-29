# The 55 criteria

WCAG 2.2, levels A and AA, with the numbers and names of the [W3C Recommendation](https://www.w3.org/TR/WCAG22/) of 12 December 2024, read
on 2026-12-29. 4.1.1 is no criterion of WCAG 2.2. The last column is a short reminder in our own words. What counts is the text of the
W3C: open it before you call something a `fail` that you are not sure of.

"axe" says whether axe-core 4.14.1 runs a rule for the criterion with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`. "part"
means that it can find some faults. It never means that the criterion is met.

| No. | Level | Name | axe | Look or try |
|---|---|---|---|---|
| 1.1.1 | A | Non-text Content | part | Does each text alternative say what the picture is there for? Is decoration hidden from screen readers? |
| 1.2.1 | A | Audio-only and Video-only (Prerecorded) | no | Recorded sound or silent video: is the same content there as text? |
| 1.2.2 | A | Captions (Prerecorded) | part | Play it: are the captions complete, right and on time? |
| 1.2.3 | A | Audio Description or Media Alternative (Prerecorded) | no | Is there a description, or a text with everything that is only shown? |
| 1.2.4 | AA | Captions (Live) | no | Live video with sound: does it have captions? |
| 1.2.5 | AA | Audio Description (Prerecorded) | no | Does a spoken description give what is only shown? |
| 1.3.1 | A | Info and Relationships | part | Do headings, lists, tables, groups and labels exist in the code wherever the eye sees them? |
| 1.3.2 | A | Meaningful Sequence | no | Read the page in the order of the code: does it still make sense? |
| 1.3.3 | A | Sensory Characteristics | no | Is something explained only by shape, place, size or sound, such as "the button on the right"? |
| 1.3.4 | AA | Orientation | no | Turn the device: does everything work upright and sideways? |
| 1.3.5 | AA | Identify Input Purpose | part | Fields about the person: do they have the right `autocomplete`? |
| 1.4.1 | A | Use of Color | part | Imagine it in gray: errors, chosen, taken, links. What is lost? |
| 1.4.2 | A | Audio Control | part | Does sound that starts by itself for more than 3 seconds have a stop button at the start? |
| 1.4.3 | AA | Contrast (Minimum) | part | 4.5:1, or 3:1 from 24 px or bold 18.66 px. Calculate it over pictures, gradients and in each state too |
| 1.4.4 | AA | Resize Text | part | Text at 200%: is anything cut off, covered or gone? |
| 1.4.5 | AA | Images of Text | no | Is there text inside a picture that could be real text? |
| 1.4.10 | AA | Reflow | no | 320 px wide: does everything fit without scrolling sideways, except tables, maps and the like? |
| 1.4.11 | AA | Non-text Contrast | no | 3:1 for edges of fields and buttons, icons, parts of charts and the focus ring |
| 1.4.12 | AA | Text Spacing | part | Line height 1.5, paragraphs 2, letters 0.12, words 0.16 times the text size: does everything stay readable? |
| 1.4.13 | AA | Content on Hover or Focus | no | What appears on hover or focus: can it be closed with Escape, reached with the pointer, and does it stay? |
| 2.1.1 | A | Keyboard | part | Put the mouse away: can everything be reached and used? |
| 2.1.2 | A | No Keyboard Trap | no | Can the focus leave each part again, also dialogs and embedded parts? |
| 2.1.4 | A | Character Key Shortcuts | no | Shortcuts with a single letter: can they be switched off or changed? |
| 2.2.1 | A | Timing Adjustable | part | Is there a time limit? Can it be switched off or made longer, with a warning before it ends? |
| 2.2.2 | A | Pause, Stop, Hide | part | What moves by itself for more than 5 seconds, or updates by itself: can it be stopped? |
| 2.3.1 | A | Three Flashes or Below Threshold | no | Does anything flash more than three times in a second? |
| 2.4.1 | A | Bypass Blocks | part | Is there a way past what repeats, such as a skip link that works or landmarks? |
| 2.4.2 | A | Page Titled | part | Does the title name this page, and change with the view? |
| 2.4.3 | A | Focus Order | no | Does the focus follow the meaning? Where is it after a dialog, a removed part or a new view? |
| 2.4.4 | A | Link Purpose (In Context) | part | Read each link with its sentence only: is it clear where it leads? |
| 2.4.5 | AA | Multiple Ways | no | Is there a second way to the page, such as navigation and search? A step in a process needs none |
| 2.4.6 | AA | Headings and Labels | no | Do headings and labels say what comes there? |
| 2.4.7 | AA | Focus Visible | no | Can the focus be seen on every kind of control, in every state? |
| 2.4.11 | AA | Focus Not Obscured (Minimum) | no | Go through with Tab at a small height: does a fixed bar or a dialog cover the focus completely? |
| 2.5.1 | A | Pointer Gestures | no | Gestures with several fingers or along a path: is there a way with single presses? |
| 2.5.2 | A | Pointer Cancellation | no | Press, move away, let go: does nothing happen? |
| 2.5.3 | A | Label in Name | part | Does the name for screen readers contain the words that can be seen? |
| 2.5.4 | A | Motion Actuation | no | Shaking or tilting: is there a button too, and can it be switched off? |
| 2.5.7 | AA | Dragging Movements | no | Everything that is dragged: does it also work with single presses, not only with keys? |
| 2.5.8 | AA | Target Size (Minimum) | part | 24 by 24 px, or enough space around it. Look at what the tool could not decide |
| 3.1.1 | A | Language of Page | part | Is the language that is named the one on the page? |
| 3.1.2 | AA | Language of Parts | part | Do sentences in another language say which one it is? |
| 3.2.1 | A | On Focus | no | Does the focus alone change nothing big, such as the page? |
| 3.2.2 | A | On Input | no | Does choosing or typing alone send nothing and go nowhere without a word before? |
| 3.2.3 | AA | Consistent Navigation | no | Is what repeats in the same order on every page? |
| 3.2.4 | AA | Consistent Identification | no | Does the same function have the same name and icon everywhere? |
| 3.2.6 | A | Consistent Help | no | Is help, such as a phone number or a chat, in the same place on each page that has it? |
| 3.3.1 | A | Error Identification | no | Send wrong input: is the field named, and the mistake in words? |
| 3.3.2 | A | Labels or Instructions | part | Does each field say before what it wants: format, unit, required? |
| 3.3.3 | AA | Error Suggestion | no | Does the message say how to correct it, where that is known? |
| 3.3.4 | AA | Error Prevention (Legal, Financial, Data) | no | Contracts, money, data, exams: can it be taken back, checked or confirmed? |
| 3.3.7 | A | Redundant Entry | no | Does anybody have to give the same thing twice in one process? |
| 3.3.8 | AA | Accessible Authentication (Minimum) | no | Signing in: does it work without remembering, copying by hand or puzzles? Can a password be pasted? |
| 4.1.2 | A | Name, Role, Value | part | Does each control tell a screen reader its name, its role, and its state when that changes? |
| 4.1.3 | AA | Status Messages | no | Is each message that comes without moving the focus announced, such as "saved" or "3 results"? |
