---
name: accessibility-review
description: "Use when a design or a running app has to be checked against WCAG 2.2 A and AA, with a result for each criterion and what still needs a person."
---

# Accessibility review

Find what shuts people out, and say for each of the 55 criteria of WCAG 2.2 A and AA what is known about it and how. Automation finds
only a part of the faults, so what no tool found is not yet a pass.

## Needs

- **`SCR` nodes:** required, with their states. Without them, stop and name the skill `ux-blueprint`. In an audit, go on
  without them or their states: judge what the running app shows.
- **Something to check,** one of: `PROTO` nodes, or the running app with its address. Without either, the result is `blocked`.
- `CMP`, `TOK`, `COPY` and `PCMP` nodes: optional.
- axe-core and Playwright of the project. Install nothing. What is missing is "not run, blocked", with the command for a person, such as
  `npm install --save-dev @axe-core/playwright`. The rest goes on.

## Do

### Main session: start the review

Start a new agent `ux-superpowers:ux-qa` with the feature, how to open it, and the check: `accessibility-design` for a design, "the
accessibility of the running app" for an app. In a later round, add what
[review rounds](../../orchestration/using-ux-superpowers/references/review-rounds.md) asks for.

### Reviewer: check

1. **See what you have.** For each state: the app, a page in HTML, or only a picture. For a design that came back from outside,
   `open` at its artboards in `revision.json` says it. A picture can show a fault. It proves no names, order, keyboard or real
   colors, so nothing passes by it.
2. **Run axe-core in every state,** with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`, also with an open dialog and
   an error. Keep its results apart from your own:
   - a violation: `fail`, once you have seen it yourself;
   - `incomplete`, so it could not decide: look yourself. If you cannot decide either, `manual-needed`;
   - no violation: no result yet.
3. **Go through it without a mouse,** at a small height too. Can everything be reached, used and left? Is the focus visible, and does
   nothing cover it completely?
4. **Use it with one finger.** Whatever is dragged or swiped also needs single presses. Keys do not replace them.
5. **Read what a screen reader gets:** names, roles and states in the accessibility tree. Is each change on the page
   announced, or does the focus go there? A region for messages has to be there before its text.
6. **Make it large and narrow:** text at 200%, 320 pixels wide, more space between lines and letters.
7. **Go through the whole process as one person:** wrong input, repeated questions, time limits, help, signing in, undoing.
8. **Go down the [55 criteria](references/criteria.md).** The table says what to look at. No criterion passes that a finding
   of yours speaks against.

One result for each criterion, the worst of all states:

| `status` | When |
|---|---|
| `pass` | You looked or tried yourself, and it is met wherever it applies |
| `fail` | Not met in one place or more |
| `manual-needed` | Nobody could decide, or it takes a real screen reader, a real device or the app. Say who tries what |
| `not-tested` | Nobody looked. Say why |
| `not-applicable` | Nothing of the kind is there, such as video |

`method` is `automated` only for a `fail` or `manual-needed` of a tool, otherwise `manual`.

Every `fail` becomes a finding with the number of the criterion, the element, and who cannot do what. One fault is one finding, also when
it fails several criteria. Its severity depends on what happens to people, not on the level. What is no criterion, such as targets
below 44 pixels (AAA), is `minor` at most.

## Write

Copy [the empty report](references/empty-report.json) into your temporary folder and fill it in, with a `note` on what you looked at
for each criterion. `target` is `design` or `app`, `at` a time such as `2026-05-04T10:00:00Z`. Leave out `tool` if none ran. In
`looked`, `as` is `app`, `html` or `image`.

Return its path, the findings in two tables, "Found by axe-core" and "Found by hand", the criteria that are `manual-needed` or
`not-tested`, and the verdict: [example](references/example.md). The agent file says what is a `fail`. Besides:

- `not-verified`: a criterion is `not-tested`, or there was only a picture of a state.
- `pass`: name each `manual-needed` one as open. Never write "conforms to WCAG".

### Main session: record it

`ux <args>` means `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`.

1. Store the report as `docs/ux-superpowers/features/<feature>/accessibility/<n>.json` with the next number. The older ones stay.
2. `ux lint <feature>`. Let the reviewer correct what the rule `reports` finds.
3. Record each finding, and for a design the verdict:

```bash
ux finding <feature> --severity major --nodes <node-id> --evidence "<evidence>" --recommendation "<change>"
ux evidence <feature> accessibility-design --verdict <verdict> --report <path of the report> --by ux-qa:<agent-id>
```

For the app, the verdict is part of `ux-verification`. Tell the person what is `manual-needed`.

## Done when

- All 55 criteria have a result with a note, each `fail` has a finding, and `ux lint` has no error of the rule `reports`.

## Stop when

- Neither the design nor the app can be opened.
- Only pictures are there: report the faults that they show.
