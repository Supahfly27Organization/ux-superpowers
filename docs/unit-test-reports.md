# Verdicts from Vitest and Jest

`ux evidence` can compute the verdict of `engineering-tests` from the JSON report of Vitest or Jest, so that a pass does not depend only
on what an agent says about the run. The tools belong to your project: the plugin never installs or starts them. With another
test tool, leave out `--tool` and give `--verdict`.

## Tag the tests

A test that belongs to an acceptance criterion has its tag at the end of the title, in Vitest and in Jest:

```ts
test('60 minutes is the longest time @AC-book-y7mk', () => { /* ... */ });
```

For a whole group, write it into the title of the `describe`. Do not use the `tags` option of Vitest for it: it fails unless the
configuration lists every tag, and Jest has no such option.

The tag says what a test is for. It does not prove the criterion: that takes a [test in a browser](browser-checks.md) with the same tag.

## Run them and record the result

```bash
npx --no-install vitest run --reporter=json --outputFile=unit-report.json
npx --no-install jest --ci --json --outputFile=unit-report.json
node <plugin>/scripts/ux.cjs evidence <feature> engineering-tests --tool <vitest|jest> --report unit-report.json --by <role>
```

Run all tests at once: name no file, no test and no shard. The author of the code may record this check.

The record keeps the path and hash of the report and how many tests passed, failed and did not run.

## How the verdict is computed

It comes from the single tests. The totals and the exit code are not used: both tools call a run with skipped tests a success.

| Verdict | When |
|---|---|
| `pass` | Every test in the report ran and passed the first time |
| `fail` | A test failed, was skipped, is only planned (`todo`), passed only when repeated or is expected to fail (`test.fails`, `test.failing`). Or a test file could not be loaded, or failed outside its tests |
| `blocked` | The run does not count, see below, or no test ran |

A run does not count, whatever its tests say, when one of these is true:

- It started before the last change of a covered file or of a test file in the report, or it lies in the future.
- A test file of the feature is not in the report: one that the evidence covers, one with the name of a covered file beside it or in
  `__tests__` (`Form.test.tsx` for `Form.tsx`), or one with the tag of a criterion. Tests for a browser do not count here.
- Snapshots were new or replaced. They were compared with nothing. Read them and run again.
- The report names no test file of this project, or one that is gone.
- Vitest is older than 2.1. Its report does not say anything about snapshots.

These rules apply to every report:

- The covered files are those of the `PCMP` nodes and of `--source`; there must be at least one.
- `--verdict` is optional. One that is better than the computed verdict is refused. A worse one is recorded.
- One report has to hold all tests of the feature. If they are in several packages, run them together from the root, or record the
  check without `--tool`.
- An unknown tool, a missing report, a report of the other tool and one above 64 MB are refused, and nothing is recorded.

## What the report does not show

- **Errors beside the tests.** Vitest prints an unhandled error and ends with exit code 1, but its report says that all is well. So look
  at the exit code. If it is not 0 while the report shows a pass, record `--verdict fail`.
- **The type check and the build.** They belong to `engineering-tests` too. If one fails, record `--verdict fail`.
- **Files that were left out and have neither the name nor the tag** that would show that they belong to the feature.
- **Whether a test checks anything.** An empty test passes. A reviewer has to read it.

Whoever can write the report can also change it. The computed verdict prevents mistakes and hasty claims; it is not proof against a
forged report.
