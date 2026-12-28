# Example: is my bike ready?

What `ux-qa` returned for the repair screen. The app ran at `http://localhost:5173`.

## What was run

- `npx --no-install playwright test tests/repair.spec.ts --reporter=json --forbid-only --update-snapshots=none`: 4 passed, 1 failed.
  Report: `playwright-report.json`
- `@axe-core/playwright` in 8 states: one violation, `color-contrast` on the disabled buttons, which WCAG exempts. Not a finding
- Own steps: 8 states at 390, 768 and 1280 pixels, keyboard, double press, reload during the answer

## Criteria

| Criterion | Test | Result |
|---|---|---|
| The day is the answer | `@AC-day-p2vn` | Passed. It checks the words, and also that they are the largest text |
| Without a connection the last answer is marked as old | `@AC-old-t6wd` | Failed: "as of 9:20" is not there |
| A yes counts once | `@AC-yes-m3xk` | Passed |
| The mechanic was faster | none | Not proven: no test has the tag `@AC-late-c5ju` |

## States, app next to prototype

| State | 390 | 768 | 1280 | What differs |
|---|---|---|---|---|
| default | seen | seen | seen | Nothing found |
| question | seen | seen | cut off | At 1280 the price runs out of the tag |
| loading | seen | seen | seen | After five seconds the phone number does not appear |
| offline | seen | seen | seen | The time of the last answer is missing |

The other four states: nothing found. `permission-denied` and `destructive-action` do not apply.

## Findings

| Severity | Node | Evidence | Recommendation |
|---|---|---|---|
| critical | AC-old-t6wd | Repair, offline, all widths: "Thursday" without "as of 9:20". Customers may come for nothing | Show the time of the last answer |
| major | AC-late-c5ju | Not proven: no test has this tag | Write it: given the question is on the screen and the server answers 409, when "No, only the brakes" is pressed, then "Chain is on" appears and the no is not shown as accepted |
| major | SCR-repair-k7q2 | Repair, loading, all widths: after ten seconds still only "Looking" | Show the phone number after five seconds, as the screen says |
| minor | CMP-tag-q7ze | Repair, question, 1280: "73 EUR in total" ends outside the tag | Let the line wrap |

## Not covered

A real screen reader, a real phone, and browsers other than Chromium.

Verdict: fail
