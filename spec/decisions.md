# Decisions

Decisions made after the specs were written. Where one differs from a spec, the decision takes precedence.

## D1. No skills that depend on a third-party system (2026-12-28)

Decided by the project owner.

Discard every upstream skill that needs an external product, account, paid license, API key or hosted service.
Figma is the main case: its skills need Figma and are governed by Figma's own terms.

Effect on the specs:

- **Figma sources are dropped**, including as method references. This replaces the references to Figma's Design to
  Code and OpenAI's Figma Implement Design in the frontend extension (sections 2 and 3). `design-to-code` is our own
  work, built around Claude Design artifacts.
- **No Figma provider is planned.** The provider abstraction stays, because Claude Design and the manual bridge both
  use it.

How the rule is applied:

- **Claude Design stays.** The spec names it as the preferred provider, and the manual bridge covers its absence.
- **Free, local, open-source tools stay**, such as Playwright and axe-core. They need no account or license purchase.
- **Platform SDKs stay** where a target platform cannot be built without them, such as Xcode for iOS.
- **Extra vendor command-line tools are not used,** even free ones that need no account, such as the `winapp`, `android`,
  `maui` and `agent-browser` tools and Impeccable's `detect`. Playwright, axe-core and the platform SDKs cover the need. This is
  our reading of the rule, and the project owner can relax it.

## D2. The interface must have personality (2026-12-28)

Decided by the project owner.

Designs must look good, must not look AI-generated, and must have a recognizable personality. The method and checks are in
"Look and personality" in the [architecture](../docs/architecture.md). This extends the `visual-design`, `ux-writing`,
`interaction-design` and `ux-critique` skills in the main spec.

## D3. Architecture approved (2026-12-28)

The project owner approved the proposed architecture with recommendations 1 to 8. The evaluation budget is still open.
Notable changes to the specs:

- Four visible checkpoints, with the 14 gates kept internal.
- Independent reviews run before the design signature.
- Code changes invalidate test evidence, not design approval.
- Enforcement warns by default.
- `design-handoff` is renamed `ux-handoff`.

## D4. Decisions made while building milestone 1 (2026-12-28)

Made by the agent that led the build, not by the project owner. The owner can change any of them. Where one differs from the
approved architecture or the milestone 1 plan, this entry says what holds now. The numbers in brackets are those of the build
log. Decisions about the build itself, tests and wording are left out.

### Checkpoints

- **Later checkpoints do not hold up earlier ones.** An item does not wait for something it depends on that a later checkpoint
  signs, and a change there does not reopen it. Otherwise `structure` and `design` would wait for each other, and every edit of
  a component would ask for a new signature on an unchanged screen (R4, R30).
- **Decisions are matched by content, not by time.** Approved content that is restored has its approval again, and merged
  branches give the same result in any order (R4b).
- **Shared files have a checkpoint of their own, `foundation`.** It covers the tokens, components, API contracts and frontend
  architecture in `project/`, and always needs a person, because every feature uses them (R6).
- **Damaged or deleted files keep the checkpoints of designed work from passing.** Otherwise losing an item could look like
  success (R8b).
- **A screen and a component can be linked from either side.** Both directions occur in real designs (R5).
- **`handoff` needs a link to the code.** With the frontend module on, a feature needs at least one component contract. Every
  contract must list its files, with or without the module (R29, R39).
- **Check results must cover what they are about.** For new features and redesigns, a result counts only if it covers every
  item that the check is about. The three checks of `verified` must name every file of the component contracts, or at least
  one source file when there is no contract. Otherwise `verified` could pass without any link to code (R7, R29, R39).
- **A bug fix touches a component also when its own check results name a file of that component.** It then needs
  `ux-verification` too (R39).
- **An older passing result still counts** when a newer one that names more files is out of date. Otherwise reverting code
  would ask for every check again. `ux status` can therefore say `passed` after a file changed, and the CI check reports that
  file (R51).
- **Accepted gap:** without a component contract, any named source file counts as the link to code. A bug fix that names an
  affected component nowhere needs only its tests, because the status cannot know what nobody wrote down (R43).

### Approvals, waivers and exceptions

- **A person can approve content that was rejected before, unchanged.** The request says so, and the new record names the
  rejection it overrides. Otherwise a rejection by mistake could be settled only by changing the design (R8).
- **A code is bound to the content, the missing points and the critical findings.** It stops working when one of them changes.
  Reviews and other findings are shown as of the request and do not end it. A new review should not void a code that the person
  already has (R36, R89).
- **A waiver covers a whole checkpoint.** It lets through everything that is open there, and the request names each open
  critical finding. The architecture had critical findings waived one at a time, but the command works on checkpoints (R32).
- **A waiver ends early** when the content it covers changes or a new critical finding is recorded, and since milestone 2 also
  when the type of work changes. A waiver of `verified` also covers the files of the component contracts, so changed
  code ends it. An emergency has the exception for that (R28).
- **A waiver of `verified` that could be bound to nothing is refused.** Only its date would end it. For the other checkpoints
  such a waiver is valid until something is added (R37, R38).
- **`neverWaive` takes names of checkpoints and of checks, and also stops waivers signed earlier.** Otherwise an old or
  hand-written waiver would get past the policy (R9b, R23).
- **An exception for an emergency may let checks in `neverWaive` through.** A person signs it, the request names those checks,
  and they stay owed. It is the one way out that the architecture leaves open (R33).
- **A typed approval always gets an answer,** also outside a project. Otherwise it would vanish without a word when Claude was
  started in the wrong folder (R55).
- **Approvals that no person typed are refused where this can be seen:** prompts of MCP servers, and shell commands of Claude
  that start another session with the approval command (R56).
- **Accepted limit: a program that starts Claude Code with the approval command by itself is recorded as a person.** The hook
  cannot see who started the program. Local approval is a record, not proof, and the approval of the pull request is there for
  proof (R80).
- **Accepted limits:** a request works only in the checkout where it was made. When an exception runs out, `verified` is open
  again, but the CI check asks for the missing checks only when a UI file of that feature changes (R88).

### Reviews and findings

- **The request shows the reviews and all open findings.** For each review it gives the role, the verdict and whether the
  reviewer was independent, with the reason if not. `ux status <feature>` lists the open findings, for audits too. They inform
  the person and block nothing new; only critical findings block (R85).
- **Accepted limit: a person can sign `design` before the reviews exist.** The request lists them as missing, and the checkpoint
  does not pass without them (R88).
- **Everyone who wrote any version of an item counts as its author** and cannot review it. Otherwise one changed word by
  somebody else would let an author review their own work (R31).
- **A review counts as independent only if the local log knows the agent.** A typed name proves nothing. A hook at the start of
  each subagent logs its ID, so that reviewers who only read can count. All other reviews are marked `unverified` and still
  count (R34, R53).
- **Content that changed unseen has no known author,** and its review is marked `unverified`. A change that only a formatter
  could make is the exception, or nearly every review would get that label (R72, R74).
- **Whoever edited a file while it could not be read counts as an author of everything in it.** Nobody can tell what they
  changed (R73).
- **Findings are closed with `ux finding --id <id> --status fixed`.** `wont-fix` is refused for a critical finding: it has to be
  fixed, or a person waives the checkpoint (R9). A major one needs `--reason`, which says which person decided it, and stays listed
  in `ux status` and in requests. Accepted limit: the tool cannot tell whether that person really did.

### Hooks

- **Records and `.ux-superpowers/` are protected in every mode, `off` included.** Open requests there decide what a code
  approves. Folders with the same names elsewhere in the project are not affected (R13, R25, R50).
- **Release commands are judged only by features whose UI files Claude edited in this checkout** and that are not verified.
  The plan stopped every pull request while any feature was unfinished, design-only ones included. Code that was written
  through a shell or on another computer is caught only in CI (R49).
- **A release check that runs out of time refuses the command in `block` and says so in `warn`.** Silence would look like a
  pass (R71).
- **`Stop` holds Claude back at most three times per feature and session,** and twice for the same state. The limit in the plan
  started again with every recorded result and could loop. `retries.stopBlocks` sets the second number and raises the first one
  when it is higher. With 0, `Stop` never holds Claude back (R54).
- **The hint on prompts recognizes only clearly worded requests,** also where there is no project. More keyword rules would
  mostly have added false alarms, so Claude has to pick up the skill from its description. To be measured in milestone 2 (R13,
  R22).
- **A redesign also claims existing component files that its `sources` match,** until its `handoff` has passed. It reworks
  components before it lists them (R26).
- **A linked path is judged both as typed and as the real path, and the stricter result counts.** Otherwise a link would lead
  around the rules, or a file named through a link would be missed. A file is unknown only when neither path is claimed (R70).
- **The hook refuses shell commands that call the approval hook directly.** That closes the simplest way around. The
  [hooks guide](../docs/hooks.md#what-gets-past-the-hooks) lists what remains (R87).

### CI check

Hooks and CI check should judge a file alike. [The guide to the CI check](../docs/ci.md) has the complete rules. A designed
feature is one of the type `greenfield`, `feature` or `redesign`.

What a changed file needs:

- **A changed UI file must be named in a current, passing result of a feature that claims it,** or be released by a waiver or an
  exception. The plan only asked whether the checkpoint was open, which misses changes after a feature is verified (R44).
- **An added UI file that only `sources` claims gives a warning,** because no approval covers that list (R86).
- **A waiver of `verified` releases only the files its record names, and an exception only files that no other feature
  claims,** through `sources` included. Otherwise one signature would switch the check off until it ends (R65, R77).
- **A file that only an audit claims is unknown UI,** in the hooks too, because an audit approves nothing. A feature that claims
  the file, also through `sources`, comes before the audit (R42, R60, R82).
- **`ui.unknown` never goes beyond `enforcement`,** in hooks and CI. A project in `warn` should not fail on unknown files (R59).
- **A claim made through a linked folder is found,** as the hook does (R82).
- **Files that are renamed out of `ui.include`, or listed in a contract but not included, give only a warning.** The project
  decides what UI is. The hook says nothing about them (R67, R82).

Who a file belongs to:

- **The check also reads who claimed a file before the change.** An approved claim cannot be dropped while the changed file
  stays, neither by a feature nor by a shared component (R64).
- **A file changes owner only through an approved component contract,** of a feature whose `handoff` has passed or of the
  project. `sources` take nothing over. A file that no contract lists needs a pull request of its own that hands it over (R75,
  R78).
- **A shared contract may move into a feature on that feature's `handoff`,** which an agent signs by default, plus all three
  checks. A person's approval can thus be replaced by an agent's, and the check prints a warning that names the move (R79).
- **A designed feature that becomes another type loses its claims.** Otherwise one changed word in `feature.json` would switch
  the design rules off (R76).
- **A pull request may remove a whole feature, records included, with a warning.** Git keeps the history. Changing or removing
  single records is an error, findings included (R11, R45, R47).

Repairs and emergencies:

- **A bug fix or refactor may not add UI files or change approved items.** Renaming a file is not adding one, and the repair
  is not blamed for approved design work in the same pull request. New check results alone do not count as design work (R46,
  R48, R63).
- **An emergency without a person's exception in force counts as a repair here.** Otherwise the word `emergency` in
  `feature.json` would let new UI through (R83).
- **A finished repair is not asked again about files of designed work.** Otherwise every old bug fix would have to be verified
  again with each change (R66).

The rules themselves:

- **A change of `config.json`, or of the type or `sources` of an existing feature, gives a warning and does not fail,** also
  with enforcement `off`. The real guard is a code owner for `config.json` (R40).
- **An empty `ui.include` gives a warning,** because the check would otherwise pass everything in silence (R41).
- **An error in `config.json` fails the check in every mode.** An invalid file falls back to the defaults, which would silently
  turn `block` into `warn` (R11).
- **When the workflow in the guide cannot read the permission of a reviewer, it goes on without counting them.** A project that
  asks for approving reviewers still fails without one (R69).
- **Accepted limit:** the content of images in Git LFS is compared only where they are checked out in full (R88).

### Configuration and command line

- **Every setting is optional, and an unknown key is an error,** so that a typo is noticed. The same goes for unknown names in
  `neverWaive`, which would protect nothing (R1, R61).
- **These patterns make the file invalid, because they cannot match:** braces and a leading `!`; in `ui.include` and `sources` a pattern that
  is empty after `./`; and in `ui.include` also `[` directly after `.` or `*`. One such pattern would switch every check off
  silently. Other square brackets are literal, because `app/[id]/page.tsx` is an ordinary file name in Next.js (R84).
  Other patterns that match nothing, such as `src` or `/src/**`, are not reported yet.
- **A pattern may start with `./`, and a trailing `/` means everything below that folder.** People write both (R18).
- **Prototypes belong under `docs/ux-superpowers/` or in a folder that `ui.exclude` names.** A general exception for prototype
  files would open an easy way around the check (R27).
- **Feature names consist of lowercase letters, digits and single hyphens, and `project` is reserved,** because they name
  folders (R20).
- **`ux` is not installed as a command.** Messages print the full `node "<plugin>/scripts/ux.cjs"` call, because a plugin with a
  `bin/` folder cannot be installed on claude.ai (R3).

## D5. Next milestones (2026-12-28)

Decided by the project owner.

- **Milestones 2 and 3 are built side by side,** with one plan. The first step takes one simple screen from the brief to working
  code. It settles the handoff between the two, and work stops there for a review by the owner.
- **The brief of a brand-new product gets a signature of its own,** before the rest of `structure`. Work on an existing product
  has no such step. This restores what the architecture asked for.
- **A change of the type of work lets nothing through.** A rejection of the brief stays, whichever checkpoint signs the brief
  now. An approval counts only for the checkpoint it was given for. A waiver names the type of work it was given for and ends
  when that changes, because another type has other needs. A waiver without that name does not count. Decided by the agent that
  leads the build.
- **The frontend is React with TypeScript and Vite.** This profile comes first. .NET is used only for the server, so .NET MAUI
  and WPF are dropped from the roadmap. Next.js and the other frameworks wait until a project needs them.
- **Evaluation runs use the owner's Claude subscription and nothing else.** No API key, no separate bill.

## D6. After the first screen (2026-12-29)

The project owner saw the first screen, agreed to build the remaining skills, and to these additions:

- **Wide windows get a layout of their own.** The first screen was correct at 768 and 1440 pixels, but empty.
- **Reviews have an end.** `minor` findings start no new round, and after the third failed review in a row the person decides. Reaching the
  limit is never a pass. The details of the rule were proposed by the agent that leads the build.
- **The corrected checks are tried early,** before other skills copy their texts.
- **One look over many weeks** (agreed the same day, while Part 3 was being built). Lint finds type, sizes and corners that are not in the system,
  and a second component for the same job. All shared parts stand on one page that a person signs. Reviews compare a new screen with
  earlier ones. The details were proposed by the agent that leads the build.
