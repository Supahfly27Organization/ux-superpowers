# The CI check

Hooks see only the edits that Claude Code makes, and a shell command or another editor gets past them. The diff of a pull
request does not. `ux check` reads that diff and the project files, so it judges a change whatever tool made it.

```bash
node <plugin>/scripts/ux.cjs check --base <ref> [--approvers <names>]
```

It compares `HEAD` with its merge base with `<ref>`: the list of changed files and the project as it was both come from
git. Commit first, because the project as it is now is read from the files on disk. Run it in the project folder, the one
that holds `docs/ux-superpowers/`. The first line says which project was checked. A repository with several projects needs
one run in each.

| Exit code | Meaning |
|---|---|
| 0 | Nothing is in the way. Warnings are printed and do not fail the run |
| 1 | A rule is not met. Each line names the file, the reason and the next command |
| 2 | Wrong usage, or the change cannot be read: no project, no repository, an unknown base or a shallow clone |

## What it reports

| Condition | Result |
|---|---|
| A record that was valid at the merge base was modified or deleted | Error |
| A record, an artifact or `config.json` is invalid, also by a [pattern that can match no file](configuration.md#path-patterns) | Error |
| A changed UI file is claimed by a feature whose handoff or verified checkpoint is open | Error in `block`, warning in `warn` |
| A changed UI file is not covered by the verification | Error in `block`, warning in `warn` |
| A changed UI file still exists, and an approved feature or shared component that claimed it no longer does | Error in `block`, warning in `warn` |
| The same, and an approved component contract has taken the file over | Warning: it names who had the file and who has it now |
| A changed UI file belongs to no feature, or only to audits | Follows `ui.unknown`, never beyond `enforcement`: `block` only warns in `warn` |
| `releaseAssurance` is `external-verified` and `--approvers` is empty | Error |
| A bug fix or refactor adds a UI file, or changes or removes an approved item | Error: correct `changeType` |
| The same for an emergency, while no exception of a person is in force | Error: ask for an exception, or correct `changeType` |
| A picture that visual tests compare with changed or is new, and its feature was verified before | Error, unless a reviewer compared it as it is now: see [stored pictures](#stored-pictures-of-visual-tests) |
| The same, but no `ux-verification` of the feature ever passed | Warning: nobody has compared the picture yet |
| `ux-verification` of a feature passes in this change, and no evidence names a picture that the feature claims | Warning: the picture may have been merged before |
| A designed feature that changed to another type has an approved item changed or removed | Error: change the type back |
| `config.json`, or the `changeType` or `sources` of an existing feature, changed | Warning |
| A new UI file is claimed through `sources` only, so no component contract lists it | Warning: no approval names it |
| A whole feature folder was removed | Warning: the feature is retired |
| `ui.include` is empty | Warning: no UI file is checked |
| An entry of `ui.include` matches no file of the head commit | Warning: it says what to write when the entry looks mistyped |
| A UI file was renamed to a name that `ui.include` does not match | Warning: it is not checked |
| A changed file that a component contract lists is not matched by `ui.include` | Warning: it is not checked |

With `"enforcement": "off"` only the two record and file errors and the warnings about changed rules and retired features are
reported.

The default is `warn`, so **a new project's check never fails on an open checkpoint**. Set `"enforcement": "block"` in
`config.json` when it should.

### Which files count as UI

Only files that `ui.include` matches and `ui.exclude` does not. That list starts empty, and then **no UI file is checked at
all**, whatever the `sources` of the features say. Files under `docs/ux-superpowers/` are never UI. **Files inside a git
submodule are not checked**: the diff shows the submodule as one entry. Run the check in the submodule's own repository.

A feature claims a file through its `sources` or through a component contract (PCMP) that lists it. A component contract of
the project claims it for everyone. An audit claims nothing. A path or pattern that starts with a linked folder also stands
for the files behind the link, because git knows only those. An entry of `ui.exclude` does so only for files that `ui.include`
reaches through the same folder, and leaves files that `ui.include` names by their real path.

Claims count both as they are and as they were at the merge base. A change cannot take an approved claim away and rewrite
the file in the same step: not by removing the feature, narrowing its `sources`, shortening or removing a contract, and not
by changing a greenfield, feature or redesign to any other type. Deleting the code together with the claim is fine. A deleted
file needs no evidence, but open checkpoints of the features that still claim it are reported. A feature or component that
had no approval at the merge base has no claim to lose.

A file can be handed over in the same change only through an approved contract:

- list it in a component contract of a greenfield, feature or redesign and have the handoff of that feature approved; or
- list it in a component contract of the project and have the foundation approved.

The new owner is then judged like any other, and a warning names the old and the new one. **`sources` alone take nothing
over**, neither new entries nor an old `src/**`: no approval covers that list. A file that no contract lists therefore needs
a pull request of its own first, which hands over the claim and leaves the file as it is.

### Covered by the verification

A UI file that changed and still exists needs one of these:

- evidence with the verdict `pass` for `engineering-tests`, `frontend-review` or `ux-verification` that names the file in its
  sources and is current: nothing it names has changed since, and the same check has not failed since. It must belong to a
  feature that claims the file; for a shared component any feature will do. Evidence of an audit never counts;
- a waiver of `verified`, in force, whose record names the file. It releases those files and no others;
- an exception of `verified`, in force, when no other feature claims the file. A file that a greenfield, feature or redesign
  claims, through `sources` only as well, is therefore released by recorded evidence and not by the exception of an
  emergency.

A checkpoint that says `passed` is not enough on its own. Older evidence can keep it passed while the only record that names
a changed file is out of date. Record the checks after the last change:

```bash
node <plugin>/scripts/ux.cjs evidence <feature> engineering-tests --verdict pass --source "<file>" --by <role>:<agent-id>
```

Every claiming feature is judged, so an old feature with broad `sources` such as `src/**` is asked again whenever a file it
claims changes. Give a feature the narrowest `sources` that are true, and retire one that is no longer wanted.

### Stored pictures of visual tests

A visual test passes with any picture that somebody stored. So a reviewer compares each one with the prototype, and the evidence of
`ux-verification` names it with `--source`, which records its hash. Such a `pass` counts while the prototype is approved as it was, and until a later `ux-verification` of the feature is no `pass`.

- Once a `ux-verification` of the feature has passed, a changed or new picture without that is an error, in `warn` too. That holds as
  well when the feature has a new approved design and is not verified again yet. No waiver or exception lifts it.
- Before that, nothing approved can be replaced, so it is a warning.
- A new version of the picture is approved by the feature whose evidence named it before, or by a greenfield, feature or redesign that
  has taken over the screen. That is one whose handoff has passed and whose own component contract lists at least one UI file that the
  old evidence for this picture names. Its `pass` names the picture and covers its own approved prototype. As for code, `sources` take
  nothing over. If a redesign puts only new files in the place of the old ones, nothing overlaps and the picture stays an error: give
  the redesign tests and pictures of its own, or retire the old feature when no screen of it is left.
- When a picture moves with its test, it still belongs to that feature. A picture of nobody that comes while one of the feature goes is
  a warning, because it may be the same one under another name. The same picture under the same name in another folder needs no
  new review.
- Pictures that no greenfield, feature or redesign has recorded or claims through `sources` are left alone. Only the folders
  `<test file>-snapshots/` and `__screenshots__/` are known.

### Bug fixes and refactors

A change counts as one when it touches the folder of such a feature, or when one of its UI files is claimed by such a feature
and by no greenfield, feature or redesign one. It may move files: a renamed file is not a new one, also where a contract
lists it. An approved item that moved as it was is unchanged when it is approved in its new place, which has to be the
project or a greenfield, feature or redesign: a refactor that promotes a component to the project needs the foundation
approved in the same pull request. Anywhere else it counts as removed. A bug fix or refactor is not blamed for design work
in the same diff: a designed feature whose artifacts or decisions changed and whose handoff is passed, or a project document
that is approved again.

An emergency is held to the same two rules until a person allows more: it adds no UI file and changes no approved item. An
exception in force lifts both for that emergency, and one that has expired does not. With another unfinished bug fix, refactor
or emergency in the same pull request, the exception covers the added files that its emergency claims and the other one does
not, and the approved items in its own folder. An approved item of another feature or of the project can then still be blamed on
the other one, because the diff does not show who changed it: use separate pull requests. Ask for the exception
before the fix goes out:

```bash
node <plugin>/scripts/ux.cjs exception <feature> --reason <reason> --until <date>
```

A repair whose folder is not in the diff is finished business: it is not asked again about a file that a designed feature
claims, although its evidence can still cover that file. Retire a finished repair by removing its folder, and it is not asked
about its other files either. `ux status` mentions this when the results of a repair are out of date. The check suggests that only when a greenfield, feature or redesign, or a component contract
of the project, claims every changed UI file of the repair. Another repair is not enough.

A feature that stops being a greenfield, feature or redesign keeps its approved items: changing or removing one is an
error, whatever its new type.

## Undoing a change

- **Revert the code and keep the records.** Records are never removed, so take them out of the revert. Where an earlier
  record still matches the restored files, the check passes. A restored file that no record names is "not covered": record a
  check for it.
- **The change was a bug fix or refactor with its own folder.** Remove that whole folder. A `git revert` that removes only its
  `feature.json` leaves records behind without it, which is an error. Keeping the folder also works, but its evidence is now
  out of date: run its checks again.
- **The change moved files that a contract lists.** Revert the artifacts together with the code; the earlier approvals match
  again.
- **The change was the first implementation of a feature.** Removing only the code leaves `verified` open and fails under
  `block`. Remove the whole feature folder, records included, which retires it.

Removing single records stays an error. Deleting a UI file that no feature claims any more is not "unknown UI".

## GitHub Actions

Save as `.github/workflows/ux-check.yml`. It ran on GitHub on 2026-12-29 with the example project: a pull
request with an approved change passed, and one with a changed file that nobody had approved failed. Not tried there: approvals by
people in a review of the pull request. That part was only run locally, with a stand-in for `gh`.

```yaml
name: UX check

on:
  pull_request:
    types: [opened, synchronize, reopened, edited]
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
          package-manager-cache: false

      - name: Check the change
        shell: bash
        env:
          GH_TOKEN: ${{ github.token }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
          BASE_REF: ${{ github.event.pull_request.base.ref }}
        run: |
          # People whose latest review, comments aside, approves the current head commit.
          reviewers=$(
            gh api --paginate "repos/$GITHUB_REPOSITORY/pulls/$PR_NUMBER/reviews?per_page=100" \
              --jq '.[] | select(.user.type == "User" and .state != "COMMENTED" and .state != "PENDING")
                    | [.user.login, .state, .commit_id] | @tsv' |
            awk -F '\t' -v head="$HEAD_SHA" '
              { state[$1] = $2; commit[$1] = $3 }
              END {
                for (user in state)
                  if (state[user] == "APPROVED" && commit[user] == head) print user
              }'
          )
          approvers=
          while read -r user; do
            [ -n "$user" ] || continue
            if ! permission=$(gh api "repos/$GITHUB_REPOSITORY/collaborators/$user/permission" --jq .permission); then
              echo "Could not read the permission of $user, so this approval is not counted"
              continue
            fi
            case $permission in
              admin | write) approvers="$approvers$user," ;;
            esac
          done <<< "$reviewers"
          node .ux-superpowers-plugin/scripts/ux.cjs check --base "origin/$BASE_REF" --approvers "$approvers"
```

- `fetch-depth: 0` is required. The default fetches one commit, and the check then ends with exit code 2.
- `edited` runs the check again when the pull request is pointed at another base branch.
- For a project in a subfolder, add `working-directory` to the last step and write the script path as
  `"$GITHUB_WORKSPACE/.ux-superpowers-plugin/scripts/ux.cjs"`.
- If the plugin repository is private, the second checkout needs a `token` that may read it.
- Pull request values reach the script only through `env`, never written into the command with `${{ }}`, so their text
  cannot become shell code.
- The token can only read. Do not change the trigger to `pull_request_target`, which gives fork pull requests more than that.
- To pin the actions as well, replace `@v7` with a full commit SHA.

### Approving reviewers

A review counts when it approves the current head commit and its author has `admin` or `write` permission on the repository
(GitHub reports `maintain` as `write` and `triage` as `read`). When a permission cannot be read, the step says so and does
not count that reviewer. The list matters only when `releaseAssurance` is `external-verified`, where the check then fails for
lack of approvers:

```json
{ "approvals": { "releaseAssurance": "external-verified" } }
```

Then the check fails on every pull request, also one without UI files, until someone approves it. The approval starts the
workflow again, and the required check takes the result of the latest run.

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
request, so a change to either can switch the check off. The check warns about a changed `config.json`, and does not fail.

Pull requests with merge conflicts do not run `pull_request` workflows. This workflow does not handle a merge queue, whose
`merge_group` event carries no pull request.

## What an approval proves

**Local approval is a record, not proof.** A program that runs under the same account can imitate a person or edit the files.
Hooks are a workflow guard, not a security boundary. The check catches unapproved and unverified UI changes, but it reads
records that the pull request itself can add. Where you need proof, use `external-verified` together with the protected pull
request approval above, and let the reviewer look at the new files under `decisions/` and `evidence/`.
