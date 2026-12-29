---
name: ux-writing
description: "Use when screens have their states and need their words: labels, buttons, errors, empty states and confirmations, true in every state and ready to translate."
---

# UX writing

Write every word that a screen shows or reads out, in the voice of the product, true and ready to translate.

## Needs

- **`SCR` nodes with their states:** required. Without the nodes, stop and name `ux-blueprint`, without states `interaction-design`. In an audit the main session adds
  them by hand.
- **`personality.md`:** optional. It decides the voice. Without it, take the voice from the existing interface, or in a new product from
  the brief, and say so.
- **Texts that are there already:** the `COPY` nodes of the feature and the texts in the code. An approved text stays word for word, unless
  the task asks to change it or it is false. Anything else that you would change is a proposal. If you cannot see whether a text is
  approved, treat it as approved. Its word for a thing stays.
- The brief and `blueprint.md`, if they are there: languages, rules, and how many characters fit.

## Do

1. **Settle the voice.** Turn the traits into three to five rules for wording, and set how loud it is:

   | Moment | Voice |
   |---|---|
   | Welcome, empty, done | Loudest. At most one playful line, and only if the voice is playful |
   | Lists, forms, buttons | Quiet. The plain word wins |
   | Errors, payments, deleting, no access | Calm and exact. No jokes, no puns, no "oops", also with a playful voice |

2. **Settle the words.** One name for each thing and each action, on all screens.
3. **Go through the states,** the hardest first. Every case that a state names gets its texts, also those only read out. An
   error says what happened, what that means for the money or the work of the person, and what to do now. Each cause that the app can
   tell apart gets its own.
4. **Ask of each sentence that states a fact: how does the app know?** From an answer that it got, the clock, a rule in the brief, or what
   the person just did. If it cannot know, say what it does know, and how to find out.
   - No answer is not a "no": "We do not know if your comment was posted", not "Posting failed".
   - A cause, a promise and "still" are facts too: "Your file is too large", "Ready in a minute", "Your draft is still here".
   - Can it become false while it is on the screen? Then it needs its time, or a text for the change.
5. **Make it ready to translate,** also with only one language.
   - Each text is a whole sentence or label, never glued together from parts. A placeholder is a value, such as a name or a time.
   - A number that changes the sentence needs plural forms, and some languages have six. Use the form of the project's translation
     library. Without one, write `{count, plural, one {# file} other {# files}}` and name it as an assumption.
   - Leave 40% room. Where the space is limited, set `max` to what fits, and use at most 70% of it, with the longest value filled in.
     If no clear word is that short, ask for more room.
   - No "left", "right" or "the arrow": Arabic and Hebrew turn the screen around.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Formats: step 5 of
[file formats](../../orchestration/using-ux-superpowers/references/file-formats.md#5-design). A finished one:
[example](references/example.md).

`copy.json`: one `COPY` node for each screen, with the screen in its `deps`. If `personality.md` decided the voice,
`DOC-personality-root` is there too.

- `strings`: keys as `<state>.<case>.<part>`, such as `error.tooLarge.title`. A text of several states has one key without a state.
- `note`: every placeholder with an example, and with its longest value where `max` is set. How the app knows a fact, where that is not
  obvious. What a joke means.
- `voice` in the first node: the rules, the volume, and the words with what they stand for. The other nodes name it.
- `assumptions`: how a value is written, the translation library, who translates what, each with who can confirm it. Never a promise or a
  rule of the business: that is a question.

Main session: `ux lint <feature>`. An error has to go. A note is a question: change the text, or say why it stays.

## Done when

- Every state that applies, and every case in it, has its texts. "Not applicable" has none.
- Every error names the event, the consequence and the next step. None is funny, unless the person asked for it.
- Every fact comes from something that the app gets or that the brief says.
- `ux lint` has no error.

## Stop when

- A text needs a case that no state names, such as a session that has run out. Propose it for the `SCR` node in your report, and go on.
- A sentence depends on a rule that nobody has set, such as how long a reservation holds. Ask, and leave it out. If the
  screens already take it for granted, write it that way and ask.
- An approved `personality.md` asks for jokes in errors, payments or deleting. Ask whether that holds there too.
