---
name: ux-writing
description: "Use when screens have their states and need their words: labels, buttons, errors, empty states and confirmations, true in every state and ready to translate."
---

# UX writing

Write every word that a screen shows or reads out, in the voice of the product, so that each sentence is true and can be translated.

## Needs

- **`SCR` nodes with their states:** required. Without them, stop and name the skill `ux-blueprint`. In an audit the main session adds
  them by hand.
- **`personality.md`:** optional. It decides the voice. Without it, take the voice from the existing interface, or in a new product from
  the brief, and say so.
- The brief and `blueprint.md`, if they are there: languages, rules, and how many characters fit.
- The texts in the code. Their word for a thing stays, also if another one is nicer.

## Do

1. **Settle the voice.** Turn the traits into three to five rules for wording. Then say how loud it is in each moment:

   | Moment | Voice |
   |---|---|
   | Welcome, empty, done | Loudest. One playful line, never two |
   | Lists, forms, buttons | Quiet. The plain word wins |
   | Errors, waiting for a payment, money, deleting, no access | No jokes, no puns, no "oops", whatever `personality.md` says. Calm and exact |

2. **Settle the words.** One name for each thing and each action, on all screens, also in what a screen reader hears.
3. **Go through the states,** the hardest first. Every case that a state names gets its texts, also those that are only read out. An
   error says what happened, what that means for the money or the work of the person, and what to do now. Each cause that the app can
   tell apart gets its own text.
4. **Ask of each sentence that states a fact: how does the app know?** From an answer that it got, the clock, a rule in the brief, or what
   the person just did. If it cannot know, say what it does know, and how the person can find out.
   - No answer is not a "no": "We do not know yet if you paid", not "The payment failed".
   - A cause, a fault, a promise and "still" are facts too: "That is our fault", "Your order still stands", "Ready in a minute".
   - Can it become false while it is on the screen? Then it needs its time, or a text for the change.
5. **Make it ready to translate,** also when only one language is planned.
   - Each text is a whole sentence or label, never glued together from parts. A placeholder is a value, such as a name or a time.
   - A number that changes the sentence needs plural forms, and some languages have six. Use the form of the project's translation
     library. Without one, write `{count, plural, one {# loaf} other {# loaves}}` and name it as an assumption.
   - Leave 40% room. Where the space is limited, set `max` to what fits, and use at most 70% of it, with the longest value filled in.
     If no clear word is that short, ask for more room.
   - No "left", "right" or "the arrow": Arabic and Hebrew turn the screen around. No idiom without a note that says what is meant.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 5 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#5-design). A finished one:
[example](references/example.md).

`copy.json`: one `COPY` node for each screen, with the screen in its `deps`. If `personality.md` decided the voice,
`DOC-personality-root` is there too.

- `strings`: keys as `<state>.<case>.<part>`, such as `error.declined.title`. A text of several states has one key without a state.
- `note`: every placeholder with an example and its longest value, how the app knows a fact where that is not obvious, what a joke means.
- `voice` in the first node: the rules, the volume, and the words with what they stand for. The other nodes name it.
- `assumptions`: each one with who can confirm it.

Main session: `ux lint <feature>`. An error has to go. A note is a question: change the text, or say why it stays.

## Done when

- Every state that applies, and every case in it, has its texts. "Not applicable" has none.
- Every error names the event, the consequence and the next step. None about money, loss or access is funny.
- Every fact comes from something that the app gets or that the brief says.
- One thing has one name on all screens.
- `ux lint` has no error.

## Stop when

- A text needs a case that no state names, such as a link that has run out. Do not add it silently: name it in your report, as a
  proposal for the `SCR` node. The rest goes on.
- A sentence depends on a rule that nobody has set, such as how long a reservation holds. Ask, and leave it out.
- `personality.md` asks for jokes about a failed payment, a loss or a person. Write it calmly and say so.
