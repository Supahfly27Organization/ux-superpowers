# Verdicts from Vitest and Jest

`ux evidence` can compute the verdict of `engineering-tests` from the JSON report of Vitest or Jest and the exit code of the run, so
that a pass does not depend only on what an agent says about it. The tools belong to your project: the plugin never installs or starts
them. With another test tool, leave out `--tool` and give `--verdict`.

## Tag the tests

A test that belongs to an acceptance criterion has its tag at the end of the title, in Vitest and in Jest:

```ts
test('60 minutes is the longest time @AC-book-y7mk', () => { /* ... */ });
```

For a whole group, write it into the title of the `describe`. Do not use the `tags` option of Vitest for it: it fails unless the
configuration lists every tag, and Jest has no such option.

The tag says what a test is for. It does not prove the criterion: that takes a [test in a browser](browser-checks.md) with the same tag.

## Run them and record the result

Each line runs the tests, writes a report and prints the exit code. Start it in the project folder, the one that holds
`docs/ux-superpowers`: the path of a report counts from there, also in a project with several packages. For Jest, the command is
`npx --no-install jest --ci --json --outputFile=unit-report-1.json`.

```bash
npx --no-install vitest run --reporter=json --outputFile=unit-report-1.json > unit-report-1.txt 2>&1; echo "exit code $?"
```

```powershell
npx --no-install vitest run --reporter=json --outputFile=unit-report-1.json > unit-report-1.txt 2>&1; "exit code $LASTEXITCODE"
```

Then record the result, with the number that was printed:

```bash
node <plugin>/scripts/ux.cjs evidence <feature> engineering-tests --tool <vitest|jest> --report unit-report-1.json --exit-code=<n> --by <role>
```

- **Take a number that is not there yet,** for the report and the output. A run that breaks off writes no report, and an old one would be
  judged in its place. After a result that is no pass, `ux` names the next free number. Add `unit-report-*` to the
  `.gitignore` of the project.
- **Send the output to a file, not through a pipe.** After `| tail` or `| Select-Object -First 1` it is another number,
  mostly 0, whatever the tests did.
- **Read the number in the same call.** In the next one it is lost. In PowerShell `$?` is only True or False: use `$LASTEXITCODE`.
- **Write `--exit-code=` with the equals sign,** so that an empty variable is noticed.

Run all tests at once: name no file, no test and no shard, also when only some of them belong to the feature.
The author of the code may record this check.

The record keeps the path and hash of the report, the exit code, and how many tests passed, failed and did not run.

## How the verdict is computed

It comes from the single tests and the exit code. The totals are not used: both tools call a run with skipped tests a success.

| Verdict | When |
|---|---|
| `pass` | Every test in the report ran and passed the first time, apart from the exception below, and the exit code is 0 |
| `fail` | A test failed, or passed only when repeated. A test of the feature was skipped, is only planned (`todo`) or is expected to fail (`test.fails`, `test.failing`, `{ fails: true }`). A test file could not be loaded, failed outside its tests or holds no test. Or the exit code is not 0 |
| `blocked` | The run does not count, see below, no test ran, or the exit code is missing |

A test file belongs to the feature when one of these is true:

- The evidence covers it: a `PCMP` node or `--source` names it.
- It has the name of a covered file, beside it or in `__tests__`: `Form.test.tsx` for `Form.tsx`.
- It has the tag of a criterion.

**The exception:** a test that was skipped, is planned or is expected to fail in any other file does not change the verdict. The result
names the file. A failed test counts wherever it is.

A run does not count, whatever its tests say, when one of these is true:

- It started before the last change of a covered file or of a test file in the report, or it lies in the future. A report that joins
  several runs is as old as the oldest of them.
- A test file of the feature is not in the report. Tests for a browser are left out here. A file counts as one when it
  - has the default name of Cypress (`*.cy.js`, `.jsx`, `.ts`, `.tsx`) or lies below a folder `cypress`,
  - imports `@playwright/…`, `playwright` or `cypress`,
  - or imports by a relative path, over at most two files, a helper that imports `@playwright/…` or `cypress`.

  A test that imports Vitest, `@jest/globals` or Testing Library never counts as one, and neither does one whose helper does, unless the
  test itself shows that it is one. Names that need the configuration, such as `@/fixtures`, are not followed.
- Snapshots were new or replaced. They were compared with nothing. Read them and run again.
- The report names no test file of this project, or one that is gone.
- Vitest is older than 2.1. Its report does not say anything about snapshots.

These rules apply to every report:

- The covered files are those of the `PCMP` nodes and of `--source`; there must be at least one.
- `--verdict` is optional. One that is better than the computed verdict is refused. A worse one is recorded.
- One report has to hold all tests of the feature. If they are in several packages, run them together from the root, or record the
  check without `--tool`.
- An unknown tool, a missing report, a report of the other tool and one above 64 MB are refused, and nothing is recorded. So are an exit
  code that is empty or not a whole number, and a 0 when the report says that the run failed.

## What the report does not show

- **Errors beside the tests.** A promise that nobody waited for, or a timer that throws after its test has ended: the run ends with exit
  code 1, but the report of either tool can say that all is well. That is what `--exit-code` is for.
- **Errors that the exit code does not show either.** The option `dangerouslyIgnoreUnhandledErrors` of Vitest hides them. Vitest also
  ends with 0 when a timer throws after the last test of its file has ended.
- **Whether the number is true.** It is the word of whoever types it. Only a 0 for a run that failed in its report is noticed.
- **The type check, the build and the browser tests.** If one of them fails, record `--verdict fail`.
- **Some tests that are expected to fail.** Jest 30 reports them. For Vitest and Jest 29, `ux` looks for `test.fails`, `test.failing` and
  `{ fails: true }` in the test files. It does not see another name for them (`const { fails } = test`), or options
  or a function of the test that come from a variable.
- **Tests that never came to the tool:** in a comment, behind an `if`, or excluded in its configuration.
- **Files that were left out and do not show that they belong to the feature,** also when their tag is put together from parts.
- **Some changes after the run:** of code that neither a `PCMP` node nor `--source` names, of the configuration of the tests, or with a
  file time that was set back.
- **Left-out unit tests that look like tests for a browser.** A test without an import of its tool is taken for one when it lies below a
  folder `cypress`, or when it or its helper imports `@playwright/…` for another reason, such as a type.
- **Whether a test checks anything.** An empty test passes. A reviewer has to read it.

Whoever can write the report can also change it. The computed verdict prevents mistakes and hasty claims; it is not proof against a
forged report.
