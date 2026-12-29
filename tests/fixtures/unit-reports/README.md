# Recorded reports of Vitest and Jest

Output of the JSON reporters of Vitest 5.1.2 and Jest 30.5.2, on Windows with Node 22, recorded on 2026-12-29. Each file comes from a
real run of small tests. Changed afterwards: the folder of the computer became `C:/project`, the folder `t` in it became `tests`, and the
JSON got line breaks.

The name begins with the tool. Two reports are from older versions: `vitest-1-passed.json` (1.6.0) and `jest-29-expected-failure.json`
(29.7.0). The commands, each with the test file of the same name and the options in the table:

```bash
npx --no-install vitest run --reporter=json --outputFile=<report> <test file>
npx --no-install jest --json --outputFile=<report> <test file>
```

| File | What was run | Exit code |
|---|---|---|
| `passed` | Three tests that pass, two of them in a `describe` | 0 |
| `failed` | One test fails, one passes | 1 |
| `skipped`, `todo` | One `test.skip` or `test.todo`, one test that passes | 0 |
| `only` | A `test.only` that passes, beside a test that would fail | 0 |
| `by-name` | The files of `passed` and `failed` with `-t "one price"`. The tests that match pass | 0 |
| `flaky` | A test that fails first and passes then: `--retry=1`, or `jest.retryTimes(1)` | 0 |
| `expected-failure` | A `test.fails` (Vitest) or `test.failing` (Jest) that fails | 0 |
| `load-error` | The test file imports a file that does not exist | 1 |
| `hook-error` | The test passes, `afterAll` throws | 1 |
| `no-tests` | No file matches, with `--passWithNoTests` | 0 |
| `new-snapshot` | `toMatchSnapshot` without a stored one | 0 |
| `updated-snapshot` | The same after the value has changed, with `-u` | 0 |
| `stopped` | The files of `failed` and `passed`, for Jest also `skipped`, one after the other with `--bail=1` | 1 |
| `unhandled` (Vitest) | The test passes and leaves a rejected promise behind | 1 |
| `crash` (Vitest) | The test calls `process.exit(3)` | 1 |

What the reports do not say:

- The version, the options and the files that were not run. With `--shard`, `--changed` or a named file, the other files are just not there.
- `test.fails` in Vitest and `test.failing` in Jest 29: the test counts as passed.
- Errors beside the tests in Vitest: `unhandled` says `"success": true`. Jest 30 ended without a report there.
