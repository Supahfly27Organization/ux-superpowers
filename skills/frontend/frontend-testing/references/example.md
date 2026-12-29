# Example: is my bike ready?

What `frontend-qa` returned for the repair page. The code was written, and one test was there. The project has Vitest, Testing Library
and Playwright.

## Criteria and tests

| Criterion | Below the browser | In the browser | Break in a copy, and who noticed |
|---|---|---|---|
| The day is the answer `AC-day-p2vn` | `repairView.test.ts`: today, tomorrow, next week, no day | Passed | Always "Thursday": 3 tests |
| Without a connection the last answer is marked as old `AC-old-t6wd` | `RepairPage.test.tsx`: with and without an earlier answer | **Failed**, finding 1 | "as of" left out: 2 tests |
| A yes counts once `AC-yes-m3xk` | `RepairPage.orders.test.tsx`: 50 rounds with random orders, seeds 1 to 50 | Passed | No check for a second press: random orders, seed 2. No check for late answers: random orders, seed 7 |
| Above 60 EUR the shop asks first `AC-ask-c8vd` | `needsQuestion.test.ts`: 60 and 60.01 | Passed | "From 60 on" instead of "above 60": 1 test |
| An answer that did not arrive is not shown as given `AC-lost-h4rs` | `RepairPage.test.tsx`: refused, error without a body, no connection | Passed | Error taken as success: 3 tests |

`AC-ask-c8vd` has a limit, so its rule has a unit test on both sides of it:

```ts
// src/repairs/needsQuestion.test.ts
test.each([
  [60, false], // The last amount that the shop may spend without asking
  [60.01, true],
])('%d EUR: ask first is %s @AC-ask-c8vd', (more, isAsked) => {
  expect(needsQuestion({ more })).toBe(isAsked);
});
```

## Run

```bash
rm -f unit-report.json; npx --no-install vitest run --reporter=json --outputFile=unit-report.json > unit-report.txt 2>&1; echo "exit code $?"
```

- 21 passed, exit code 0. The report is `unit-report.json`
- `npx --no-install playwright test`: 3 passed, 1 failed. Type check and build pass

## Findings

| Severity | Node | Evidence | Recommendation |
|---|---|---|---|
| major | AC-old-t6wd | Repair page, connection lost after an earlier answer: "Thursday" without "as of 9:20". `e2e/repair.spec.ts:41` fails | Show the time of the last answer |
| major | AC-day-p2vn | `e2e/repair.spec.ts:12` waited up to 40 seconds for the day. The history shows 5 until March, "slow on Mondays". It is 5 again and passes here | Measure the answer of the real server on a Monday: people may still wait that long |

## A question

`AC-yes-m3xk` says "counts once". Is that per phone, or per repair, when two people of one family both press? The tests cover one phone.

## Not covered

A real server: the test gives all answers, in the form that `API-repair-w2ns` describes. Browsers other than Chromium.

## What the main session did

The report and the exit code were good, but a browser test had failed. So it recorded both findings and this:

```bash
ux evidence repair-status engineering-tests --tool vitest --report unit-report.json --exit-code=0 --verdict fail --by frontend-qa:<agent-id>
```

The developer added the time. After that all tests ran again. The same command without `--verdict`, with the new exit code, recorded `pass`.
