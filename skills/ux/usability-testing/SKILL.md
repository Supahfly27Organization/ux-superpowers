---
name: usability-testing
description: "Use when somebody wants to know if people manage with a prototype or an app: a test plan for real people, their results, or a simulated walkthrough."
---

# Usability testing

Find out where people get stuck. Only people can show that. A walkthrough without them finds what is obvious, and it is called
"simulated" everywhere: in its file, in the report and to the person.

## Needs

- **Something to use,** one of: `PROTO` nodes, or the running app. Without either, stop and name the skill `prototype-design`.
- `FLOW` and `SCR` nodes and `brief.md`: optional. They say who does what, and why. Without them, ask the person who the people are and
  what they want to get done.

## Do

### Main session: the plan for a test with people

1. **The question.** What does the person want to decide with the result? Write three to five questions that watching can answer.
   "Do they like it?" is none.
2. **Whom.** People from the brief who have the need, with what makes them different here, such as "has never done it". No colleagues
   and nobody who worked on it. A few people show where it goes wrong. They give no percentages.
3. **The tasks,** three to six, the most important one first. A task is a situation and a goal in the words of daily life:
   - Give the reason and everything that the person would know or hold: dates, names, a letter.
   - Use no word of a button, label or message that shows the way, and name no place on the screen. Compare each task with all texts
     of the screens. Everyday names of things may stay: a task has to sound as people talk.
   - Let one task go wrong, and one be about changing or undoing.
   - Write down how one sees that it is done, and which screen it starts on. The people do not hear that.
4. **What is said.** The opening: the screen is tested, not they; think aloud; stop at any time; what is noted. While they work: wait,
   then "What are you looking for?" or "What do you expect?". No hint, no praise, no "Did you see the button?". After a fixed time
   help, and note it.
5. **What is written down** for each person and task: done, done with help or not done, the seconds if somebody measured, what they
   did and said. Guesses about the reason stand apart.
6. **Personal data.** Results name nobody. There is only "person 3", also in quotes, and no email address, employer or anything else
   that shows who it was. The list of names, the consent and recordings stay with the person who leads the test, outside of the
   project, and are deleted when they are not needed any more.
7. Try the plan once yourself on the prototype. Can each task be done in it?

### Reviewer: the simulated walkthrough

The agent `ux-superpowers:ux-reviewer` does it, as somebody who meets the screens for the first time. Give it the name of the feature, "a
simulated usability walkthrough", pictures of all states, and the tasks. For each step of each task it answers:

1. Do these people want to do this step at all, with what they know?
2. Do they see what they need for it?
3. Do they understand that it is what they need?
4. After it: do they see that it worked, and what comes next?

A "no" is a problem: the step, the element, what a newcomer would think instead. A "yes" needs a reason that is on the screen. It says
what could happen, never what a person did: no people, quotes, times or rates. Its verdict is not recorded, because no checkpoint
asks for it.

### Main session: results of real people

Only what the person hands over is real: notes, recordings, a table. Take the names out before you save anything. Count what was seen, such as
"3 of 5 people looked for the price first", and do not make up what is missing. If somebody asks you to play the people, do the
simulated walkthrough and say what it is.

## Write

In `docs/ux-superpowers/features/<feature>/usability/`, each with the next number. Older files stay:

| File | What |
|---|---|
| `plan-<n>.md` | The plan, with a sheet for notes |
| `real-<n>.json` | What people did |
| `simulated-<n>.json` | The walkthrough that the reviewer returned |

The form of both results, and a finished plan: [example](references/example.md). `ux <args>` means
`node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. Then, in the main session, `ux lint <feature>`: the rule `reports` refuses a simulated
result under the name `real-`, and a person who is more than a number. Record each problem, with the word "simulated" where it is one:

```bash
ux finding <feature> --severity major --nodes <node-id> --evidence "Simulated: <step, element, problem>" --recommendation "<change>"
```

## Done when

- No task gives the way away, and each one can be done in the prototype.
- The plan says how names and recordings are kept.
- `ux lint` has no error of the rule `reports`.
- What you tell the person says "simulated" in its first sentence, or how many real people it was.

## Stop when

- Nothing can be used yet.
- The person wants results of people who were not there. Offer the plan and the walkthrough.
