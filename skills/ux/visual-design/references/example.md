# Example: who waters today?

A community garden has twelve beds and a list on the shed that is always out of date. The new app has one main screen: which beds need water
today, and who does it. The brief says: "Mostly older people, on their phones, outdoors. Some look on the computer at home in the morning."

This is `personality.md` after the choice. The pages and pictures are in `docs/ux-superpowers/features/water-today/directions/`.

```md
# Personality

## Taste

Asked on 4 May, the chair of the garden:

- Likes: the radio weather for sailors ("four words and I know"), a seed catalog from 1970 ("you want to grow everything in it"),
  a ticket machine in Zurich ("it waits for me").
- Dislikes: the app of the city ("points and badges for taking out the trash").
- Rules: none. The name of the garden is written "Am Bahndamm".

## Assumed

- Nobody needs a dark theme: the phone is used in daylight. The chair can confirm it.

## Traits

| Is | Is not | In the picture, after five seconds | Also in |
|---|---|---|---|
| Brief | Curt | One word for each bed, never a second line | Wording: no sentence over eight words |
| Hearty | Cute | Whole areas in full green or beet red, thick letters. No pastels, no faces | Imagery: no badges |
| Patient | Slow | Few things, each as large as three fingers, with much ground around it. Nothing counts or warns | Behavior: nothing disappears by itself |

## Signature

The garden from above, in which a bed that is watered turns from earth to full green.

## Volume

Loud when all beds are done: the whole garden is green. Quiet when a bed was forgotten: same picture, one word, nobody is blamed.

## Directions

Set aside: a list of beds with a check box, and the paper on the shed.

| | 1. The question | 2. The person | 3. Another world: harbor pilots |
|---|---|---|---|
| Idea | The garden shows where it is dry | The neighbor over the fence says what is left to do | Whoever takes a job moves it to their side |
| Largest thing, what people take it for, and its traits | Twelve fields as they lie in the garden: "our garden". In full color (hearty), one word in each (brief) | "Beans. Roses. Then tea.": what a neighbor would say. Brief, and alone on the screen (patient) | Two halves, sun yellow and black: "to do, and done". Hearty, with names only (brief) |
| Third trait | Patient: wide paths between the fields | Hearty: beet red up to all edges | Patient: what is taken stays there until evening |
| Narrow | The garden from above | One sentence, and "I will" under it | Open above, taken below |
| Wide | The garden with paths, gate and tap | The sentence, and the week with its people on one line | Three columns: open, taken, done |
| Usual state, only wide | Who comes when, written on the path to each bed | Who came on the days before | What was done today, and by whom |
| "The beans are taken", only wide | The name on the path to the beans, and at the right what else is dry | Today's place in the week has the name | The beans under "taken", with their old place still open |
| Beds in the first view | 12 | 2 | 7 |
| The next step, and where | Touching a brown field | "I will", under the sentence | Moving a bed over the line |
| Typeface, and why | Roboto Slab on all systems, a file with the app (Apache 2.0). The pictures show Cambria in its place. Its thick feet stay readable in the sun | Constantia on Windows, Charter on Apple, Noto Serif on Android. The letters of a book suit a sentence that somebody says | Bahnschrift on Windows, Avenir Next Condensed on Apple, Roboto Condensed on Android. Narrow letters let one word fill the screen |
| Colors | Leaf green, earth brown | White on beet red | Black, sun yellow |
| Lowest contrast of a text | 6.4 | 8.8 | 12.0 |

## What strangers saw

Agents that saw only the pictures, and the sentence "older people in a garden, on their phones". No person was asked.

| | Would do first | Had to work out | After the correction |
|---|---|---|---|
| 1 | "Touch a brown bed": right | Nothing | Not changed |
| 2 | "Read on": wrong. "I will" stood small and gray, far below | Whether "Then tea" is a task | "Press I will": right. The button is beet red and stands under the sentence |
| 3 | "Drag a name down": right | Which half is mine | The halves are named "Open" and "Taken". Still has to be read |

Both would rather work with 1: "It is the garden. I see where it is dry without reading."

Worst faults: in 1, "the word in the far beds is small". In 2, "I do not see the other beds". In 3, "two names stand too close to
tell apart". Only made wider: 2, at first. Now the week stands beside the sentence.

## Choice

Direction 1, by the chair of the garden, 9 May: "I see my bed at once, and I do not have to read."

- It costs: it needs the plan of the garden, and somebody has to change it when beds move.
- Direction 2 lost because people want to see all beds before they go home.
- Direction 3 lost because most come alone. It comes back if two groups share the garden.

## Look

- Typeface: Roboto Slab, because its thick feet stay readable in the sun. The chair said yes to the file. Turned down: a handwritten one,
  because it makes the garden cute.
- Colors: leaf green for watered, earth brown for dry, beet red only for "today". All from the beds themselves.
- Wide: the garden with its paths, and the names on them. The phone shows the fields without names.

## Voice

Short main sentences, "you", the bed by what grows in it and not by its number. "Beans need water", never "Task overdue".
```

**How direction 1 was found.** The first idea from this place was a bar for each bed that gets shorter as it dries. Nobody in the garden
thinks of a bed as a bar: it has to be explained. The garden from above is what they see when they come through the gate, so it needs no
key, and it carries "hearty" before any color is chosen.

**What the look at the pictures changed.** In direction 3, the names in the left column started 6 pixels lower than those beside them, and
"taken" stood in the heading and again on each bed. When the beans were taken, the computer first showed a new page with a sentence and a
button. Now the board stays, and the beans lie under "taken".

The person had no look to keep. If the garden had approved colors, all three directions would have them, and differ in the other rows.
