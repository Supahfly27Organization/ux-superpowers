# Release notes

## 0.2.1 (2026-12-30)

Small corrections. Nothing has to be changed in a project.

- **Wide typefaces:** `ux-verification` no longer calls the check "not covered" when the app is already as wide as Verdana or DejaVu
  Sans, as on many Linux computers. Its script now tells "missing" from "already there".
- **Sketches:** `visual-design` asks each direction for one short row of distances.
- **`ux lint` with long chains of variables:** 1,500 tokens that each name the next one take less than a second. They took about 45.
- **Evaluation runner:** a stored path or name that leads out of its folder is refused, and a run that cannot be graded again keeps
  its old grade. All 64 stored runs were graded again, and no grade changed.

## 0.2.0 (2026-12-29)

0.1.0 recorded approvals and checks. In 0.2.0 Claude also gets the skills for the work itself, from the first idea to tested code.
Whether work with the plugin is better than without is not measured yet. This and what else is not covered or not proven stands in the [README](../README.md#what-is-not-covered-or-not-proven).

### What is new

**Skills, agents and playbooks**

- 23 more skills: 16 for UX, such as research, screens, look, texts, prototype and reviews, and 7 for frontend code and its tests.
- 10 agents. Three of them only review.
- In a new product the look is chosen before the wireframes fix what stands where. Of the three directions one is drawn freely, by an
  agent without the rules of the plugin, and you hear which one only after you chose. It is
  [not shown](../README.md#what-is-not-covered-or-not-proven) that the look is better than plain Claude's.
- How much picture a screen gets follows what people do on it: facts lead where they compare, follow or answer things, and the thing
  itself where they choose, make or arrange them.
- Four [playbooks](architecture.md#playbooks) give the order of the steps and say where you sign: new product, feature, redesign and audit.
- An order of work beside Superpowers and Product Superpowers, if they are installed.
- Rules of its own for React with Vite.

**Approvals and records**

- In a new product (`greenfield`), the brief is signed before the rest. The setting is
  [`approvals.brief`](configuration.md#approvalsbrief).
- Every screen says what it shows in each of ten states, or why one cannot happen. The checkpoint `structure` asks for it.
- Navigation, wireframes and texts can be written down, and are signed with the rest.
- One page, `project/system.html`, shows the look and the shared components. It is signed with `foundation`.
- After the third failed review in a row of the same kind, `ux evidence` says that a person should decide how to go on.

**Commands**

| New | What it does |
|---|---|
| `ux lint <feature>`, `ux lint project` | Looks for mistakes in the files, such as a dead end in a flow or a color that is no token |
| `ux render <feature>`, `ux render project` | Writes pages for people from the files: `flows.md`, `handoff.md`, and the tokens on `system.html` |
| `ux design request`, `ux design import` | Asks for a design made outside the terminal, and stores what comes back. See [Claude Design](claude-design-integration.md) |
| `ux tokens` | Lists the design tokens that your code has |
| `ux stack` | Shows the UI framework of your project and its tools |
| `ux evidence ... --tool` | Computes a result from the report of [Playwright](browser-checks.md) or of [Vitest and Jest](unit-test-reports.md) |

`ux status` also names the skill for the next step, and an entry of `ui.include` that matches no file.

**Hooks and CI**

- A new hook asks a reviewer once for its verdict when it is missing. It stays silent in auto mode.
- The start of a session names the UI framework. After an edit, Claude hears of raw colors and secrets in a component.
- `ux check` finds pictures of visual tests that were changed and that no reviewer compared.

**Example**

- [A small app](../examples/room-booking/README.md): a redesign from an old screen to checked React code.

### When you update from 0.1.0

How to update: see [Update](../README.md#update).

Your records and approvals are read as before. But finished work can open again, because more is asked for. For the same reason, an open approval code is
refused when something new is missing, such as the `states` of a screen. Nothing is recorded then, and you ask for a new code.

**Which work opens again**

| Type | Its screens have the ten states | They do not |
|---|---|---|
| `feature`, `redesign` | It stays passed | It goes back to `structure` |
| `greenfield` | It goes back to `brief` | It goes back to `brief`, then to `structure` |
| `bugfix`, `refactor`, `emergency`, `audit` | It stays as it is | It stays as it is |

**What to do then**

- **Screens without `states`:** all ten have to be there, or say why one cannot happen. You can ask Claude to add them. Then, in this order: you
  approve `structure`, the critique and the accessibility review of the design run again, you approve `design`, an agent signs the handoff, and the
  app is checked again. The results of the unit tests and of the code review stay valid.
- **`greenfield` with all states:** approve `brief`, which is a new checkpoint, and then `structure`. Nothing has to be reviewed again.
- **Until `handoff` has passed again,** `block` denies changes to the code of this work, and `warn` gives a hint. You can leave it as it is until you
  change its code.

**In CI**

- **Put the commit of 0.2.0 into `ref` of your [workflow](ci.md#github-actions) together with the update.** 0.1.0 calls an approval of `brief`
  invalid, and then the check fails.
- `ux check` does not fail for old work that a change does not touch. When a change touches its code, the check gives an error with `block` and a
  warning with `warn`. That was so in 0.1.0 too, when the checks were out of date.
- Once the check of an app has passed, a changed or new picture of its visual tests is an error until a reviewer has compared it. This also
  holds with `warn`. See [stored pictures](ci.md#stored-pictures-of-visual-tests).

**In commands**

- `ux evidence <feature> ux-verification --verdict pass` needs the report of Playwright when the feature has acceptance criteria.
- `ux finding ... --status wont-fix` needs `--reason` for a major finding: which person decided it, and why.
- The new command `ux lint` ends with an error for a screen without a wireframe, also in finished work. No checkpoint waits for that, and `ux check` does not
  look at it.

**A file of your own** named `personality.md` or `system.html` in `docs/ux-superpowers/project/` is now signed with `foundation`, which then opens.

## 0.1.0

The first version: approvals with a code, checkpoints, the command line `ux`, hooks, the check for pull requests and one skill that
teaches Claude the workflow.
