# Checks in a browser

`ux evidence` can compute the verdict of `ux-verification` from the JSON report of Playwright, so that it does not depend on
what an agent says about the run. Playwright and its browsers belong to your project: the plugin never installs or starts them.

## Tag the tests

A test proves an acceptance criterion through a tag with its ID:

```js
test('a visitor books a room', { tag: '@AC-book-y7mk' }, async ({ page }) => { /* ... */ });
```

## Run them and record the result

Set the environment variable `PLAYWRIGHT_JSON_OUTPUT_FILE` to a file in the project, for example `playwright-report.json`. Then:

```bash
npx playwright test --reporter=json --update-snapshots=none
node <plugin>/scripts/ux.cjs evidence <feature> ux-verification --tool playwright --report playwright-report.json --by <role>:<agent-id>
```

The record keeps the path and hash of the report, the Playwright version and the result for each criterion.

## How the verdict is computed

It comes from the single tests. The totals and the exit code are not used, because Playwright also exits with 0 after skipped
and flaky tests.

| Verdict | When |
|---|---|
| `pass` | Every test in the report ran and passed the first time, and every acceptance criterion of the feature has one. Without criteria, as in a bug fix, one passed test is enough |
| `fail` | A test failed, was skipped (`skip`, `fixme`), passed only when repeated or is marked with `test.fail()`, or a criterion has no test |
| `blocked` | The run does not count: it started before the last change of a covered file, no test ran, a browser is missing, or Playwright reported a problem with the run |

- Every test in the report counts, also those of other features. Run only the tests of this feature if others are not ready.
- The covered files are those of the `PCMP` nodes and of `--source`; there must be at least one. Their modification time counts,
  so a new checkout needs a new run.
- `--verdict` is optional. One that is better than the computed verdict is refused. A worse one is recorded, because a reviewer
  can see more than the tests do.
- `fail` and `blocked` are recorded too. The output names the criteria that are not proven and what to run next.
- An unknown tool, a missing report, a file that is not a Playwright report or one above 64 MB is refused, and nothing is recorded.

The report is a file in your project, and whoever can write it can also change it. The computed verdict prevents mistakes and
hasty claims; it is not proof against a forged report.

When Playwright is not installed or older than 1.62, a verdict other than `pass` comes with the command to install it. A person
decides whether to run that command.
