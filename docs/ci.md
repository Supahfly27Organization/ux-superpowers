# The CI check

Hooks see only the edits that Claude Code makes, and a shell command or another editor gets past them. The diff of a pull
request does not. `ux check` reads that diff and the project files, so it judges a change whatever tool made it.

```bash
node <plugin>/scripts/ux.cjs check --base <ref> [--approvers <names>]
```

It compares the commits of `HEAD` since its merge base with `<ref>`. Commit first: the list of changed files comes from the
commits, while the content is read from the files on disk. Run it in the project folder, the one that holds
`docs/ux-superpowers/`. A repository with several projects needs one run in each.

| Exit code | Meaning |
|---|---|
| 0 | Nothing is in the way. Warnings are printed and do not fail the run |
| 1 | A rule is not met. Each line names the file, the reason and the next command |
| 2 | Wrong usage, or the change cannot be read: no project, an unknown base or a shallow clone |

## What it reports

| Condition | Result |
|---|---|
| A decision, evidence or finding file was modified or deleted | Error |
| A record, an artifact or `config.json` is invalid | Error |
| A changed UI file belongs to a feature whose handoff or verified checkpoint is open | Error in `block`, warning in `warn` |
| A changed UI file belongs to no feature, or only to an audit | Follows `ui.unknown` |
| `releaseAssurance` is `external-verified` and `--approvers` is empty | Error |
| A bug fix or refactor adds a UI file, or changes a file that was approved | Error: correct `changeType` |

With `"enforcement": "off"` only the first two rows are reported.

The default is `warn`, so **a new project's check never fails on an open checkpoint**. Set `"enforcement": "block"` in
`config.json` when it should. A file counts as UI only if `ui.include` matches it, and that list starts empty.

A change counts as a bug fix or refactor when it touches the folder of such a feature, or when one of its UI files is claimed
by such a feature and by no greenfield, feature or redesign one.

## GitHub Actions

Save as `.github/workflows/ux-check.yml`.

```yaml
name: UX check

on:
  pull_request:
  pull_request_review:
    types: [submitted, dismissed]

permissions:
  contents: read
  pull-requests: read

jobs:
  ux-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
          persist-credentials: false

      - uses: actions/checkout@v7
        with:
          repository: Supahfly27Organization/ux-superpowers
          ref: <full commit SHA of the version you reviewed>
          path: .ux-superpowers-plugin
          persist-credentials: false

      - uses: actions/setup-node@v7
        with:
          node-version: 22

      - name: Check the change
        shell: bash
        env:
          GH_TOKEN: ${{ github.token }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
          BASE_REF: ${{ github.event.pull_request.base.ref }}
        run: |
          approvers=$(
            gh api --paginate "repos/$GITHUB_REPOSITORY/pulls/$PR_NUMBER/reviews?per_page=100" \
              --jq '.[] | select(.user != null and .state != "COMMENTED" and .state != "PENDING")
                    | [.user.login, .state, .commit_id, .author_association] | @tsv' |
            awk -F '\t' -v head="$HEAD_SHA" '
              { state[$1] = $2; commit[$1] = $3; role[$1] = $4 }
              END {
                for (user in state)
                  if (state[user] == "APPROVED" && commit[user] == head && role[user] ~ /^(OWNER|MEMBER|COLLABORATOR)$/)
                    printf "%s,", user
              }'
          )
          node .ux-superpowers-plugin/scripts/ux.cjs check --base "origin/$BASE_REF" --approvers "$approvers"
```

- `fetch-depth: 0` is required. The default fetches one commit, and the check then ends with exit code 2.
- For a project in a subfolder, add `working-directory` to the last step and write the script path as
  `"$GITHUB_WORKSPACE/.ux-superpowers-plugin/scripts/ux.cjs"`.
- If the plugin repository is private, the second checkout needs a `token` that may read it.
- Pull request values reach the script only through `env`, never written into the command with `${{ }}`, so their text
  cannot become shell code.
- The token can only read. Do not change the trigger to `pull_request_target`, which gives fork pull requests more than that.
- To pin the actions as well, replace `@v7` with a full commit SHA.

### Approving reviewers

The step keeps each person's latest review, ignoring comments, and counts it when it approves **the current head commit** and
comes from an owner, member or collaborator. `author_association` does not say whether that person may write to the
repository, so the branch rule below is what enforces who can approve. The list only matters when `releaseAssurance` is
`external-verified`:

```json
{ "approvals": { "releaseAssurance": "external-verified" } }
```

Then the check fails on every pull request, also one without UI files, until someone approves it. The approval starts the
workflow again. If the earlier failed run still blocks the merge, re-run its failed job.

## Make the check required

In the repository settings, add a branch ruleset for the default branch (or a branch protection rule) with:

1. **Require status checks to pass**, with `ux-check`, the job name. Do not add `paths` filters to the workflow: a required
   check that never runs stays pending and blocks the merge.
2. **Require a pull request before merging**, with at least one approval, and dismiss stale approvals on new commits.
3. **Require review from code owners**, with a `CODEOWNERS` file for the parts that control the check:

```text
/.github/                              @your-org/maintainers
/docs/ux-superpowers/config.json       @your-org/maintainers
```

Step 3 matters. The check reads `config.json` as the pull request leaves it, and the workflow also comes from the pull
request, so a change to either can switch the check off.

Pull requests with merge conflicts do not run `pull_request` workflows. This workflow does not handle a merge queue, whose
`merge_group` event carries no pull request.

## What an approval proves

**Local approval is a record, not proof.** A program that runs under the same account can imitate a person or edit the files.
Hooks are a workflow guard, not a security boundary. The check catches unapproved and unverified UI changes, but it reads
records that the pull request itself can add. Where you need proof, use `external-verified` together with the protected pull
request approval above, and let the reviewer look at the new files under `decisions/` and `evidence/`.
