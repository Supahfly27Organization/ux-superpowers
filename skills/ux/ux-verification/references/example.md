# Example: is my bike ready?

What `ux-qa` returned for the repair screen, and what the main session did with it. The app ran at `http://localhost:5173`.

## What was run

- `npx --no-install playwright test tests/repair.spec.ts --reporter=json --forbid-only --update-snapshots=none`: 6 passed.
  Report: `playwright-report.json`
- `@axe-core/playwright` in all thirteen states: no violation found. That does not show that the screen conforms to WCAG
- Own steps: the thirteen states at 390, 768 and 1280 pixels, 390 with text at 200%, each width again in Verdana with
  wide text spacing, keyboard, double press, reload during the answer

## Criteria

| Criterion | Test | Result |
|---|---|---|
| The day is the answer | `@AC-day-p2vn` | Passed. It checks the words, and also that they are the largest text |
| Without a connection the last answer is marked as old | `@AC-old-t6wd` | **Not proven.** The test passed, but it only looks for "Thursday" |
| A yes counts once | `@AC-yes-m3xk` | Passed. It counts the requests |
| An answer that did not arrive is not shown as given | `@AC-lost-h4rs` | Passed |
| A no ends the extra work and can be changed | `@AC-no-b7fy` | Passed |
| The mechanic was faster | `@AC-late-c5ju` | Passed |

## States, app next to prototype

| State | 390 | 768 | 1280 | What differs |
|---|---|---|---|---|
| default | seen | seen | seen | Nothing found |
| question | seen | seen | cut off | At 1280 the price runs out of the tag |
| loading | seen | seen | seen | The phone number of the shop is missing. The prototype has it in every state |
| offline | seen | seen | seen | The time of the last answer is missing |

The other nine, `answering`, `not-sent`, `thanks`, `destructive-action`, `disabled`, `success`, `empty`, `error` and `partial-data`:
nothing found. `permission-denied` does not apply.

## Is it true?

| Message | How the app knows it | What was tried |
|---|---|---|
| "Thursday" | The last answer of the shop's server | Lost the connection, then changed the day: the old day stands there as if it were new. First finding |
| "Thank you. We replace the chain too" | The server confirmed the yes | Delayed and refused the answer: the message waits for it. Nothing found |

## Findings

| Severity | Node | Evidence | Recommendation |
|---|---|---|---|
| critical | AC-old-t6wd | Repair, offline, all widths: "Thursday" without "as of 9:20". Customers may come for nothing. The test does not notice it | Show the time of the last answer. Let the test look for "as of 9:20" and "You have no connection. This may have changed." too |
| major | SCR-repair-k7q2 | Repair, loading, all widths: only "Looking". Who waits in vain has no way on | Show the phone number of the shop, as the design does |
| minor | CMP-tag-q7ze | Repair, question, 1280: "73 EUR in total" ends outside the tag | Let the line wrap |

## Not covered

A real screen reader, a real phone, and browsers other than Chromium.

Verdict: fail

## What the main session recorded

One `ux finding` for each of the three rows, and the verdict of `ux-qa`:

```bash
ux evidence repair-status ux-verification --tool playwright --report playwright-report.json --verdict fail --by ux-qa:<agent-id>
```

All six tests passed, so the report alone shows `pass`. The worse of the two counts, and the record says `fail`.

After the repair, a new agent checked everything again and said `pass`. Before the main session called the feature verified, it told
the person what was still open: "One small thing: the words on the buttons are a little smaller than in the design, because the
button of the site is reused. You can leave it, or change the button for the whole site."
