# Checks in a browser

`ux evidence` compares the verdict of `ux-verification` with the JSON report of Playwright, so that a pass does not depend only on
what an agent says about the run. Playwright and its browsers belong to your project: the plugin never installs or starts them.

## Tag the tests

A test proves an acceptance criterion through a tag with its ID:

```js
test('a visitor books a room', { tag: '@AC-book-y7mk' }, async ({ page }) => { /* ... */ });
```

## Run them and record the result

Set the environment variable `PLAYWRIGHT_JSON_OUTPUT_FILE` to a file in the project, for example `playwright-report.json`. Then:

```bash
npx playwright test --reporter=json --forbid-only --update-snapshots=none
node <plugin>/scripts/ux.cjs evidence <feature> ux-verification --tool playwright --report playwright-report.json --verdict <verdict> --by <role>:<agent-id>
```

Run all projects of your configuration at once, without shards.

The record keeps the path and hash of the report, the Playwright version and the result for each criterion.

## How the verdict is computed

It comes from the single tests. The totals and the exit code are not used, because Playwright also exits with 0 after skipped
and flaky tests.

| Verdict | When |
|---|---|
| `pass` | Every test in the report ran and passed the first time, and every acceptance criterion of the feature has one. Without criteria, as in a bug fix, one passed test is enough |
| `fail` | A test failed, was skipped (`skip`, `fixme`), passed only when repeated or is marked with `test.fail()`, or a criterion has no test |
| `blocked` | The run does not count, see below. Or no test failed, but none ran, a browser is missing, or Playwright reported a problem with the run |

A run does not count, whatever its tests say, when the report shows one of these:

- It started before the last change of a covered file or of a file with acceptance criteria, or it lies in the future.
- Playwright is older than 1.64, or its version is not in the report. Older reports do not name the projects that were run.
- It is a report of shards joined with `merge-reports`, because that leaves out the settings of the run.
- Visual checks were switched off (`--ignore-snapshots`, `ignoreSnapshots`), or the run could replace the approved pictures:
  every `--update-snapshots` mode except `none` and `default`.
- Tests were left out: `--shard`, `--project`, `--last-failed` or `--only-changed`.
- `forbidOnly` was off. A `test.only` hides all other tests, and the report does not mention them.

These rules apply to every report:

- Every test in the report counts, also those of other features. Run only the tests of this feature if others are not ready,
  by naming their files or with `--grep`.
- The covered files are those of the `PCMP` nodes and of `--source`; there must be at least one. Their modification time counts,
  so a new checkout needs a new run.
- Any edit of the file with the acceptance criteria, such as `handoff.json`, makes the report too old, even if no criterion changed.
- `--verdict` is the verdict of the reviewer and always required. One that is better than the computed verdict is refused. A worse
  one is recorded, because a reviewer can see more than the tests do.
- While the feature has acceptance criteria, a `pass` without `--tool playwright` and a report is refused.
- A picture that the tests of the report compare with has to be named with `--source`, or the verdict is `fail`. A reviewer names it after
  comparing it with the approved prototype, because a test passes with any picture that somebody stored. Found are pictures in
  `<test file>-snapshots/` and `__screenshots__/<test file>/`. With another `snapshotPathTemplate` nobody is reminded.
- When such a picture changes after the feature was verified once, `ux check` gives an error until there is a new `pass` of
  `ux-verification` with the hash of the new picture, recorded while the prototype was approved as it is now. Before the first `pass` it
  is a warning: see [stored pictures](ci.md#stored-pictures-of-visual-tests).
- `fail` and `blocked` are recorded too. The output names the criteria that are not proven and what to run next.
- An unknown tool, a missing report, a file that is not a Playwright report or one above 64 MB is refused, and nothing is recorded.

The report is a file in your project, and whoever can write it can also change it. The computed verdict prevents mistakes and
hasty claims; it is not proof against a forged report.

When Playwright is not installed or older than 1.64, a verdict other than `pass` comes with the command to install it. A person
decides whether to run that command.
