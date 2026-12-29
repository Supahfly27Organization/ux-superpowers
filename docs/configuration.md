# Configuration

A project has one `config.json`, and each feature has one `feature.json`. Below, `ux` stands for:

```text
node "<plugin folder>/scripts/ux.cjs"
```

Settings act in two places: the hooks, which run inside Claude Code sessions, and `ux check`, which runs in CI
([ci.md](ci.md)). The hooks are a workflow guard, not a security boundary. A local approval is a record, not proof of who
gave it.

## config.json

The file is `docs/ux-superpowers/config.json`. A folder with this file is a project. Commands look for it in the current
folder and then upwards, the hooks also upwards from an edited file. `ux init` creates it, with an empty `ui.include`.

Every key is optional. An empty object gives these defaults:

```json
{
  "schema": "ux/config@1",
  "enforcement": "warn",
  "modules": ["ux", "frontend"],
  "ui": {
    "include": [],
    "exclude": ["**/*.test.*", "**/*.spec.*", "**/*.stories.*"],
    "unknown": "warn"
  },
  "approvals": {
    "brief": "human",
    "structure": "human",
    "design": "human",
    "handoff": "agent",
    "verified": "computed",
    "releaseAssurance": "local-prompt",
    "neverWaive": []
  },
  "retries": { "stopBlocks": 2 }
}
```

Your keys are laid over the defaults one by one. A list replaces the default list; it does not add to it.

**If the file is invalid** (not JSON, an unknown key, a wrong value, a [pattern that can match no file](#path-patterns)), all of
it is ignored and the defaults apply. Then:

- no file counts as UI, so no edit is checked;
- only a person can approve, and approvals by agents stop counting;
- no waiver counts, and no new waiver or exception can be requested;
- `ux check` reports the error and exits 1, whatever `enforcement` the file says.

`ux status` names the error first, and suggests no request or approval until the file is repaired.

### Path patterns

`ui.include`, `ui.exclude` and `sources` use the same patterns. A pattern is matched against the path from the project
folder, with `/` between folders.

- `**` matches any number of folders. `*` and `?` stay within one name.
- All other characters are literal, so `app/[id]/page.tsx` names a file of Next.js.
- A leading `./` is ignored. A trailing `/` means everything below that folder.
- Windows and macOS ignore letter case. Linux does not.

Some patterns can match no file. They would switch the checks off without a word, so they make `config.json` or `feature.json`
invalid, and the error says what to write instead:

| Pattern | Refused in | Write |
|---|---|---|
| Braces, such as `src/**/*.{ts,tsx}` | All three lists | One pattern per ending. `?` in place of a brace in a file name |
| A leading `!`, such as `!src/generated/**` | All three lists | The pattern without `!`, in `ui.exclude` |
| Only `./` | `ui.include`, `sources` | A folder, such as `src/` |
| `[` directly after `.` or `*`, such as `*.[jt]sx` | `ui.include` | One pattern per ending. `?` in place of a bracket in a file name |

### `schema`

- Default: `"ux/config@1"`
- Allowed: `ux/config@1`

The version of this file format. It changes nothing.

```json
{ "schema": "ux/config@1" }
```

### `enforcement`

- Default: `"warn"`
- Allowed: `off`, `warn`, `block`

How strict the plugin is.

| | `off` | `warn` | `block` |
|---|---|---|---|
| Edit of a UI file whose design is not approved | nothing | a note to Claude, once per file and session | the edit is refused |
| `gh pr create`, `gh pr merge`, `gh release create` or `npm publish` while a feature with UI files edited here is not verified | nothing | a note to Claude | the command is refused |
| Claude says the work is done while such a feature is not verified | nothing | a message to you | Claude is told to continue, see `retries.stopBlocks` |
| A reviewer of the plugin ends without a verdict | nothing | it is asked once | it is asked once |
| Hint to Claude on a prompt that clearly asks for UX work | none | yes | yes |
| `ux check` in CI, open checkpoint | not checked | warning, exit code 0 | error, exit code 1 |

`warn` can still fail `ux check`. These are errors with `warn` too: a changed or removed record, an invalid file, a bug fix
or refactor that adds a UI file or changes an approved item, an emergency that does so without an exception, a changed or new picture of the visual tests of a feature that was verified before, until
a reviewer has compared it, an approved item that changes together with the type of its
feature, and `external-verified` without `--approvers`. [ci.md](ci.md) has the whole list.

In every mode, the hooks refuse an edit by Claude's file editing tools of a record file (approvals, check results,
findings) and of anything under `.ux-superpowers/`, where the plugin keeps its local state. Claude still gets the state of
the project at the start of a session, and a note when an edit puts check results out of date. With `off`, `ux check` still reports invalid files, changed records, changes to the rules and removed features.
The `ux` commands work the same in every mode.

The refusal of release commands reads the command text. There are ways around it.

```json
{ "enforcement": "block" }
```

### `modules`

- Default: `["ux", "frontend"]`
- Allowed: `ux`, `frontend`

With `frontend`, the checkpoint `handoff` of a new feature or redesign also needs a component contract (`PCMP`) and an
approved `project/frontend-architecture.md`. Without it, neither is needed. The check `frontend-review` is needed for
`verified` either way.

A module that is off also has its skills left out: `ux status` names none of them, and Claude skips their rows in a playbook. The
checkpoints stay. So without `frontend` you build the code from `handoff.md` yourself, or with another tool, and record the result of
its tests as `engineering-tests`, as `ux status` says. Without `ux` you make the structure, the design and the handoff yourself, or with
another tool, and they are still signed.

```json
{ "modules": ["ux"] }
```

### `ui.include`

- Default: `[]`
- Allowed: a list of path patterns

Which files are user interface code. **While the list is empty, no file is checked**, neither by the hooks nor by
`ux check`, whatever the `sources` of your features say. Files under `docs/ux-superpowers/` never count.

An entry that matches no file checks nothing, so `ux status` and `ux check` name it. `ux status` looks at the files in the
project folder, without what a wildcard finds in `.git`, `node_modules` or `.ux-superpowers`. `ux check` looks at the files
of the head commit, and says nothing with `"enforcement": "off"`. It is a warning and leaves `config.json` valid, so you
can list a folder before its first file is there. Where the entry looks mistyped, the message says what to write:

| Entry | Write |
|---|---|
| A folder without a pattern, such as `src` | `src/**` |
| A leading `/`, such as `/src/**` | `src/**` |
| Only `.` | `**`, or a folder |
| A backslash, on Linux and macOS | `/` |

```json
{ "ui": { "include": ["src/**/*.tsx", "src/**/*.css"] } }
```

### `ui.exclude`

- Default: `["**/*.test.*", "**/*.spec.*", "**/*.stories.*"]`
- Allowed: a list of path patterns

Files that are not UI code although `ui.include` matches them. Your list replaces the default, so repeat the defaults you
still want.

Keep prototypes under `docs/ux-superpowers/`, or in a folder that this list names. Elsewhere a prototype counts as UI code
when `ui.include` matches it. Then an edit of it asks for an approved design, and the design cannot be approved without the prototype.

```json
{ "ui": { "exclude": ["**/*.test.*", "**/*.spec.*", "**/*.stories.*", "prototypes/**"] } }
```

### `ui.unknown`

- Default: `"warn"`
- Allowed: `off`, `warn`, `block`

What happens to a UI file that no feature lists in `sources` and no component contract lists in `files`. A file that only
`audit` features claim counts as such a file too.

In `ux check`, a changed file that lost its approved feature or shared component in the same change is not merely unknown:
it follows `enforcement`, whatever this setting says.

`enforcement` is the upper limit, in the hooks and in `ux check`. An edit is refused, and the check fails, only when both
are `block`. With `"enforcement": "warn"` the most you get is a warning, and with `off` nothing.

```json
{ "ui": { "unknown": "block" } }
```

### `approvals.structure`

- Default: `"human"`
- Allowed: `human`, `agent`

Who may approve the checkpoint `structure`. With `human`, a person types `/ux-superpowers:approve <code>`. With `agent`,
an agent may also run `ux approve <feature> structure --by <role>`. A change back to `human` stops the earlier approvals
by agents from counting.

The project's shared files (checkpoint `foundation`) always need a person.

```json
{ "approvals": { "structure": "agent" } }
```

### `approvals.brief`

- Default: `"human"`
- Allowed: `human`, `agent`

The same for the checkpoint `brief`, which only a new product (`greenfield`) has. In other features the brief is approved
with `structure`, and this setting does nothing.

```json
{ "approvals": { "brief": "agent" } }
```

### `approvals.design`

- Default: `"human"`
- Allowed: `human`, `agent`

The same for the checkpoint `design`.

```json
{ "approvals": { "design": "agent" } }
```

### `approvals.handoff`

- Default: `"agent"`
- Allowed: `human`, `agent`

The same for the checkpoint `handoff`.

```json
{ "approvals": { "handoff": "human" } }
```

### `approvals.verified`

- Default: `"computed"`
- Allowed: `computed`

Nobody approves `verified`. It passes when the check results for the current content are there. There is nothing to change.

```json
{ "approvals": { "verified": "computed" } }
```

### `approvals.releaseAssurance`

- Default: `"local-prompt"`
- Allowed: `none`, `local-prompt`, `external-verified`

Only `external-verified` changes something: `ux check` then fails unless it gets `--approvers <names>`, the people who
approved the pull request. It fails also for a change without UI files. It does not check the names; the CI workflow has
to take them from a trusted place ([ci.md](ci.md)). With `"enforcement": "off"` nothing is asked.

`none` and `local-prompt` behave the same in this version.

```json
{ "approvals": { "releaseAssurance": "external-verified" } }
```

### `approvals.neverWaive`

- Default: `[]`
- Allowed: a list of `foundation`, `brief`, `structure`, `design`, `ux-critique`, `accessibility-design`, `handoff`, `verified`, `engineering-tests`, `frontend-review`, `ux-verification`

A waiver lets work go on although a checkpoint has not passed. In `ux check`, a waiver of `verified` releases only the files
that its record names. A checkpoint cannot be waived when the list holds its name
or the name of a check it needs. A waiver recorded earlier stops counting too.

| Checkpoint | Names that forbid its waiver |
|---|---|
| foundation | `foundation` |
| brief | `brief` |
| structure | `structure` |
| design | `design`, `ux-critique`, `accessibility-design` |
| handoff | `handoff` |
| verified | `verified`, `engineering-tests`, `frontend-review`, `ux-verification` |

Any other value makes the file invalid, as described above. The error names the value and the allowed ones.

An exception for an emergency (`ux exception`) still lets these through. The request that the person sees names them.

```json
{ "approvals": { "neverWaive": ["ux-verification"] } }
```

### `retries.stopBlocks`

- Default: `2`
- Allowed: a whole number, 0 or more

Used only with `"enforcement": "block"`. When Claude says the work is done, although a feature with UI files edited in the
session is not verified, Claude is told to continue. `stopBlocks` is how many times that happens for the same state of a
feature. Over all its states, it happens at most 3 times per feature and session, or `stopBlocks` times when that is
higher. With 0 it never happens. It does not happen while an approval request waits for a person.

The claim is recognized in plain English only, and some are missed.

```json
{ "retries": { "stopBlocks": 1 } }
```

## feature.json

The file is `docs/ux-superpowers/features/<slug>/feature.json`. `ux feature <slug> --title <title> --type <type>` creates
it, with empty `sources` and `documents`. All keys are required, so there are no defaults. While the file is invalid, no
checkpoint of the feature passes.

```json
{
  "schema": "ux/feature@1",
  "slug": "checkout",
  "title": "Checkout",
  "changeType": "feature",
  "sources": ["src/checkout/**"],
  "documents": [
    {
      "id": "DOC-checkout-b5ye",
      "kind": "brief",
      "path": "docs/ux-superpowers/features/checkout/brief.md",
      "deps": []
    }
  ]
}
```

### `schema`

- Default: none, required
- Allowed: `ux/feature@1`

The version of this file format.

### `slug`

- Default: none, required
- Allowed: lowercase letters, digits and single hyphens, such as `guest-checkout`. Not `project`

The name of the feature in commands. It must equal the folder name.

### `title`

- Default: none, required
- Allowed: any text that is not empty

Shown by `ux status`. A change reopens nothing.

### `changeType`

- Default: none, required
- Allowed: `greenfield`, `feature`, `redesign`, `bugfix`, `refactor`, `emergency`, `audit`

Which checkpoints apply.

| Value | Checkpoints |
|---|---|
| `greenfield` | `brief`, `structure`, `design`, `handoff`, `verified`. For a new product: its brief is approved before the rest |
| `feature` | `structure`, `design`, `handoff`, `verified` |
| `redesign` | The same as `feature`. It also claims files of existing components, see below |
| `bugfix`, `refactor` | Only `verified`, with `engineering-tests`. `ux-verification` too when the change touches an approved component |
| `emergency` | Only `verified`, with all three checks. A person can grant an exception until a date; the checks are still owed. In `ux check` it releases only files that no other feature claims, audits aside. Without it, `ux check` lets an emergency add no UI file and change no approved item |
| `audit` | None. It reviews and changes nothing, so neither its `sources` nor its component contracts claim a file |

**A redesign claims every UI file that its `sources` match**, also a file that an existing component lists. Until its
`handoff` passes, the hooks treat an edit of such a file as an edit of unapproved design. Keep its `sources` narrow.

`ux check` warns when a change alters `changeType` or `sources` of an existing feature. An approved `greenfield`, `feature` or
`redesign` that changes to any other type loses its claims: a UI file of it that changes in the same pull request is then
reported, as an error with `block`.

A change of the type ends every waiver of the feature. A new product has its brief signed on its own, so a change to or from
`greenfield` asks for new signatures: for the brief, and for `structure`, which loses or gains it. A rejection stays
until the content changes or a person approves the same content after all.

### `sources`

- Default: none, required
- Allowed: a list of path patterns, which may be empty

The code of the feature. A UI file that matches belongs to it: the hooks check an edit against this feature's design, and
`ux check` asks this feature to cover the change. It also decides whether a bug fix touches an approved component. Only
files that `ui.include` matches are UI files. A change of the list reopens no approval.

For a file that a component contract lists, other than that of an audit, the hooks ignore the `sources` of every feature that is not a redesign.
`ux check` does not: it also asks each feature whose `sources` match, except audits. It does not ask a bug fix or refactor
whose folder the change leaves alone about a file that a greenfield, feature or redesign claims.

In `ux check`, `sources` cannot take a file over from an approved feature or shared component in the change that edits it.
Only an approved component contract can; see [ci.md](ci.md).

### `documents`

- Default: none, required
- Allowed: a list, which may be empty. Each entry has the four keys below

The documents of the feature that are approved as a whole, such as the brief.

### `documents[].id`

- Default: none, required
- Allowed: `DOC-<name>-` and four characters from `a`–`z` and `2`–`7`. `ux id DOC <name>` prints a new one

`<name>` is lowercase letters, digits and hyphens. The last four characters cannot be 0, 1, 8 or 9.

Other items name the document by this ID in their `deps`.

### `documents[].kind`

- Default: none, required
- Allowed: `brief`, `research`, `blueprint`, `requirements`, `architecture`, `prototype`

`brief`, `research`, `blueprint` and `requirements` are approved with `structure`, `prototype` with `design`. In a
`greenfield` feature, `brief` and `research` are approved with the checkpoint `brief` instead. A new
product, feature or redesign needs a `brief` and a `blueprint`. Do not list `architecture` here: the architecture belongs in
`project/frontend-architecture.md`, and here no checkpoint covers it.

### `documents[].path`

- Default: none, required
- Allowed: the path of a file, from the project folder

The approval is bound to the content of this file. A change reopens it. Line endings and spaces at the ends of lines do
not count.

### `documents[].deps`

- Default: none, required
- Allowed: a list of item IDs, which may be empty

What the document depends on. When one of those changes, the document has to be approved again. An item of a later
checkpoint is the exception: it is approved there.
