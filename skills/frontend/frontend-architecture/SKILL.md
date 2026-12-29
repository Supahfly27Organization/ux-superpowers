---
name: frontend-architecture
description: "Use when an app or a new product has no agreed frontend-architecture.md yet, or when its framework, folders, state, data access, styling or tests have changed."
---

# Frontend architecture

Write down how this frontend is made, so that everybody who adds a part builds it like the rest. In an existing app you describe.
You decide only what nobody has decided yet.

## Needs

- **An existing app:** its code. **A new product:** `brief.md` or `REQ` nodes, or what the person tells you about users, server and
  constraints. Without any of these, stop and ask.
- **The output of `ux stack`:** the clients, their installed versions, scripts and the profile. If you cannot run commands and did not get it,
  read each `package.json` yourself and say that the installed versions were not looked up.
- **An existing `project/frontend-architecture.md`:** change only what is not true any more. Every change reopens `foundation`.
- `REQ` nodes: optional. They show what a new product needs from its technology.

## Do

1. **Start with the profile** that `ux stack` names: its README, `structure.md`, and another topic only where something has to be decided.
   In a new product it names none: read `${CLAUDE_PLUGIN_ROOT}/profiles/<framework>/README.md` as soon as that framework is prescribed or
   considered. So far there is `react-vite`. Rules for a version that is not installed do not count. Without a profile, go by the code.
2. **Describe the code, not what is written about it.** For folders, state, data, styling and tests, open two or more places each. What most
   of the code does is the rule. What differs is an exception: note its file, so that nobody copies it.
3. **Sort each statement** into one of three:

   | | In an existing app | In a new product |
   |---|---|---|
   | **kept** | What the code does, with a file that shows it | What the person or the server prescribes |
   | **new** | Only where the code has no answer and the next work needs one. With the reason | Every other decision. With the reason |
   | **open** | Two ways are equally common, or only a person can know it. Who decides, and what holds until then | The same |

   What you would do differently is none of the three. A way of working that the team uses is kept, also when there is a newer one, and
   the document proposes no replacement. What people see and can do is not decided here either: that is open, and the design settles it.
4. **Name no library that is not installed,** also not as an alternative. One exception: a requirement that the project cannot meet with what it has.
   Then it is open, with that requirement. In a new product each library needs a requirement, and "none" is a good answer.
5. **Write only what holds for every feature.** A person signs this file once for all of them. Ask of each sentence: is it still true and useful
   when another feature is built next year? The screens, requests, questions and faults of one feature go into your reply, for its brief or handoff.
6. **Draw the boundaries:** what each folder may import and what it may not. Then say for each kind of new part where it goes and which existing
   file is its model.
7. **Say how it is proved:** the project's own scripts and what each one covers, also what it does not, such as a build without a type
   check. Name the browser of the tests, here and in CI. If there are no browser tests, say so.

## Write

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`. A finished one: [example](references/example.md).

`docs/ux-superpowers/project/frontend-architecture.md`, one or two pages, with these headings:

1. **Stack:** a table with topic, what is used, kept or new, and the file or the reason
2. **Folders and boundaries**
3. **Where new parts go:** a table with part, place, model
4. **State and data**
5. **Styling**
6. **Tests and commands**
7. **Exceptions:** files that differ and are no model
8. **Open:** question, who decides, what holds until then

With several clients, describe all of them, each in its own part. If nobody said which ones count, ask that under Open.
Change no code and no other document, and install nothing.

In your reply: what you found for the next feature, faults in the code, and which commands you ran with what result.

Main session: `ux lint project`, then `ux request project foundation`. The person signs. An agent cannot.

## Done when

- Every row and rule is marked kept, new or open. Each kept one names a file, each new one a reason.
- Every library in it is in a `package.json`, or stands under Open with the requirement that needs it.
- Versions are the installed ones, or it says that they are not known.
- No sentence is about a single feature.
- Somebody who adds a page finds its folder, its model, its styles and its test without asking.

## Stop when

- A requirement does not fit the stack, such as pages that a server has to draw. Name both.
- The person wants to upgrade, or to replace a part. That is a task of its own, with its own tests. Describe what is there today.
