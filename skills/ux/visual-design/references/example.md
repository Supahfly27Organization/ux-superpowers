# Example: who waters today?

A community garden has twelve beds and a list on the shed that is always out of date. The new app has one main screen: which beds need water
today, and who does it. The brief says: "Mostly older people, on their phones, outdoors. Some look on the computer at home in the morning."

This is `personality.md` after the choice. The pages and pictures are in `docs/ux-superpowers/features/water-today/directions/`. No
wireframe existed yet: the grey pages were drawn afterwards, in the arrangement of direction 3.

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

The screen answers: where is it dry today? Always in sight: all twelve beds, dry or watered. Only when asked for: the notes of a
bed, and last week. Used for a minute a day. What people do most here is choose a bed, and they know it by where it lies: so the
beds themselves lead, and what else is dry stands beside them in words.

Set aside: a list of beds with a check box, and the paper on the shed. The numbers come from the lot.

| | 3. The question | 1. Another world: harbor pilots | 2. Drawn freely, as its pictures show it |
|---|---|---|---|
| Idea | The garden shows where it is dry | Whoever takes a job moves it to their side | A card for each dry bed, the driest on top |
| What leads, what people take it for, and its traits | Twelve fields as they lie in the garden: "our garden". In full color (hearty), one word in each (brief), wide paths (patient) | Two halves: "to do, and done". Hearty, with names only (brief). What is taken stays until evening (patient) | A pile of cards: "my tasks". Brief, and neither hearty nor patient |
| Narrow | The garden from above | Open above, taken below | Cards one below the other |
| Wide | The garden with paths, gate and tap | Three columns: open, taken, done | The cards, and the week as a table beside them |
| Usual state, only wide | Who comes when, written on the path to each bed | What was done today, and by whom | Who waters on the other days |
| "The beans are taken", only wide | The name on the path to the beans, and at the right what else is dry | The beans under "taken", with their old place still open | The card of the beans turns pale and names who has it |
| The next step, and where | Touching a brown field | Moving a bed over the line | "I will" on the top card |
| Colors, and what each tells apart | Earth brown: dry. Leaf green: watered. Beet red: today, and nothing else. The word in the field says it too | Sun yellow: open. Black: taken. The halves have their names | Blue for vegetables, pink for flowers, green for herbs, each with a small picture. Orange: "I will" |
| Typeface, and why | Roboto Slab on all systems, a file with the app (Apache 2.0). The pictures show Cambria in its place. Its thick feet stay readable in the sun | Bahnschrift on Windows, Avenir Next Condensed on Apple, Roboto Condensed on Android. Narrow letters let one word fill the screen | The typeface of each system. No reason given |
| Lowest contrast of a text | 6.4 | 12.0 | 4.6 |

## What strangers saw

Agents that saw only the pictures of all three, before the chair did, and the sentence "older people in a garden, on their phones". No
person was asked.

| | Would do first | Had to work out | After the correction |
|---|---|---|---|
| 1 | "Drag a name down": right | Which half is mine | The halves are named "Open" and "Taken". Still has to be read |
| 2 | "Press I will": right | What the three colors mean | Its agent wrote the kind into each card |
| 3 | "Touch a brown bed": right | Nothing | Not changed |

Both would rather work with 3: "It is the garden. I see where it is dry without reading." One liked the colors of 2: "I find my
tomatoes at once."

## Choice

Direction 3, by the chair of the garden, 9 May: "I see my bed at once, and I do not have to read."

- Told after the choice, and only then written here: 2 was drawn freely, by an agent that had the brief, the taste and the three
  lines above.
- It costs: it needs the plan of the garden, and somebody has to change it when beds move.
- Direction 1 lost because most come alone. It comes back if two groups share the garden.
- Direction 2 lost because people want to see all beds before they go home.

## Look

- Typeface: Roboto Slab, because its thick feet stay readable in the sun. The chair said yes to the file. Turned down: a handwritten one,
  because it makes the garden cute.
- Colors: leaf green for watered, earth brown for dry, beet red only for "today". All from the beds themselves, and each with its word.
- Arrangement, as it now stands in `behavior.responsive`: narrow, the fields as they lie, without names. Wide, the garden with its
  paths, the names on them, and at the right what else is dry.

## Voice

Short main sentences, "you", the bed by what grows in it and not by its number. "Beans need water", never "Task overdue".
```

**How direction 3 was found.** The first idea from this place was a bar for each bed that gets shorter as it dries. Nobody in the garden
thinks of a bed as a bar: it has to be explained. The garden from above is what they see when they come through the gate, so it needs no
key, and its colors are those of the beds: brown when dry, green when watered.

**What the look at the pictures changed.** In direction 1, the names in the left column started 6 pixels lower than those beside them, and
"taken" stood in the heading and again on each bed. When the beans were taken, the computer first showed a new page with a sentence and a
button. Now the board stays, and the beans lie under "taken".

The person had no look to keep. If the garden had approved colors, all three directions would have them, and differ in the other rows.
