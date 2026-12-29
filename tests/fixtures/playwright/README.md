# Recorded Playwright reports

Output of the JSON reporter of `@playwright/test` 1.66.1 with its own Chromium, on Windows with Node 22, recorded on
2026-12-28. Each file comes from a real run of small tests against `data:` pages. The only change afterwards: the folders of
the computer were replaced by `C:/project`, `C:/browsers` and `C:/nodejs`.

Every run used one worker, `updateSnapshots: 'none'`, `forbidOnly: true` unless the table says otherwise, and this command, with `PLAYWRIGHT_JSON_OUTPUT_FILE` naming the file:
`npx --no-install playwright test --reporter=json <test file>`, with the options in the table.

| File | What was run |
|---|---|
| `passed.json` | Three tests that pass. Two are tagged with `{ tag: '@AC-...' }` in a `describe`, one has the tag in its title |
| `failed.json` | `AC-book-aaaa` fails, `AC-book-bbbb` passes |
| `flaky.json` | One retry: `AC-book-aaaa` fails first and passes then |
| `skipped.json`, `fixme.json` | `AC-book-aaaa` is a `test.skip` or `test.fixme`, `AC-book-bbbb` passes |
| `expected-failure.json` | `AC-book-aaaa` calls `test.fail()` and fails, which Playwright counts as expected |
| `no-tests.json` | The named test file does not exist |
| `load-error.json` | The test file requires a file that does not exist |
| `stopped.json` | The tests of `failed.json` with `--max-failures=1` |
| `list.json` | The tests of `passed.json` with `--list`, so none was run |
| `browser-missing.json` | The tests of `passed.json` with an empty browser folder |
| `one-browser-missing.json` | The same in two projects: Chromium is installed, Firefox is not |
| `thrown-value.json` | The test file throws a text instead of an error |
| `ignored-snapshots.json` | A page that differs from its picture, with `--ignore-snapshots`. It passes |
| `updated-snapshots.json` | The same with `--update-snapshots=all`. It passes and replaces the picture |
| `shard.json` | The tests of `passed.json` and a file with a failing test, with `--shard=1/2`, which leaves the second file out |
| `merged.json` | Two shards that pass, joined with `merge-reports` |
| `one-of-two-projects.json` | The tests of `passed.json` with `--project=chromium`. The configuration also has `firefox` |
| `only.json` | `forbidOnly: false`. `AC-book-aaaa` is a `test.only` that passes and hides `AC-book-bbbb`, which would fail |
| `last-failed.json` | `AC-book-aaaa` failed in an earlier run and passes now, with `--last-failed` |
| `only-changed.json` | `passed.spec.js` was changed, `failed.spec.js` was not, with `--only-changed` |

In a report a tag has no `@`: `{ tag: '@AC-book-aaaa' }` becomes `"tags": ["AC-book-aaaa"]`. A tag in the title counts too.
