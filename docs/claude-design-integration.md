# Claude Design

How the plugin works with Claude Design, and without it. **Checked on 2026-12-29** against the official pages named below. The
detailed notes are in [research note 06](research/06-claude-design.md).

No part of the plugin needs Claude Design. Each step has a manual way that ends in the same files, so a project can change between both
at any time. What Claude does is described in [providers/claude-design](../providers/claude-design/README.md) and
[providers/manual](../providers/manual/README.md).

## The nine capabilities

- **Native:** Claude can do it in a session with a person, in a way that an official page describes.
- **Manual:** a person or the plugin does it. Claude Design has nothing for it that Claude could use.
- **Unavailable:** it does not exist there.

| Capability | Status | In the plugin | What the official pages say |
|---|---|---|---|
| 1. Find out if it is there | Native | The skill lists the artifact templates and looks for "Design". It creates nothing | "To see which ones your session has, ask Claude to list the artifact templates available to you" [A] |
| 2. Design system | Native, typed by the person | Not started by the plugin. The prompt carries tokens and components | `/design-sync` publishes a React design system. Local session, Claude Code 2.1.334 or later, or 2.1.329 with feature flags [A, C]. In beta, off by default on Enterprise [D] |
| 3. Structured brief | Native in the plugin | `ux design request` writes `prompt.md` and `request.json` | A prompt has a goal, a layout, content and an audience [S]. No fixed form is described |
| 4. Ask for a design | Native. Manual without the template | Claude creates it from `prompt.md` after a "yes", or a person hands `prompt.md` over | From a conversation, from the Artifacts tab, or with `/design` in Claude Code 2.1.265 or later [S, C] |
| 5. Import and export | Import: native by link. Export: manual | `ux design import` stores the files, whichever way they came | "Claude Code can save the page's full source to a local file" [A], said of artifacts in general. Export as HTML, PDF, PNG or ZIP is under Share, for a person [S, E] |
| 6. Revisions | Manual | `revisions/<n>/` with a SHA-256 for each file | "Claude Design doesn't have version history yet" [S] |
| 7. Feedback of a review | Native for comments. Manual otherwise | Findings are kept by `ux finding` and go into the next request | Claude can read comments by the address, and reply to those sent to it. Claude Code 2.1.221 or later [A] |
| 8. Approval | Unavailable | The checkpoint `design` holds the hashes of the stored files | Nothing is described |
| 9. Handoff to the build | Native by link or menu | Not used: the build reads the stored and signed files | "Hand off to Claude Code" in the menu of the design [S]. The content of that package is not described |

Sources: [A] [artifacts](https://code.claude.com/docs/en/artifacts),
[C] [commands](https://code.claude.com/docs/en/commands),
[D] [design systems](https://support.claude.com/en/articles/14604397-set-up-your-design-system-in-claude-design),
[E] [what artifacts are](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them),
[S] [getting started](https://support.claude.com/en/articles/14604416-get-started-with-claude-design).

The standalone site and its own server for tools closed on December 14, 2026
([moving from it](https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude)). Guides that use
`/design-login` or projects on that site are out of date.

## When it is not there

From Claude Code, artifacts need a paid plan and a session signed in with `/login`, on Anthropic's own service. They are off by default with `claude -p`,
in the Agent SDK and in GitHub Actions, and an organization can turn them off [A]. In all these cases a person can take the
[manual route](../providers/manual/README.md). The plugin does not try to work it out from versions and settings: what the session lists is what
counts.

## Who draws

The question is asked once for each feature. An open request is the answer that is kept.

| Answer | Who draws |
|---|---|
| Claude Design. Named first when the session lists "Design" | Claude, in the account of the person, after a "yes" |
| Another tool, or a designer | The person, with `prompt.md` |
| No answer, or nobody is there | Claude, as HTML pages in the project. Nothing waits for a person |

If pages were drawn in the project while a request is open, the request stays open. A design that comes back later is imported as a
revision, as always.

## What was tried

| | Tried | Result |
|---|---|---|
| Listing the templates in a session | 2026-12-29 | "Design" and "Design System" are listed. Nothing was created |
| `ux design request` and `ux design import` with files made by hand | 2026-12-29 | Covered by `tests/design-request.test.cjs` and `tests/design-return.test.cjs` |
| One design from the template "Design", filled from `prompt.md` and the wireframes of `examples/checkout` | 2026-12-29 | Works in two steps: created empty and private, then filled with 25 files at once |
| The names of the artboards | 2026-12-29 | All 24 as asked. The file of the first one has to be called `Main.dc.html`, and its name stands in the title in `canvas.json`. The import reads such titles |
| How the artboards stand in the files | 2026-12-29 | As HTML, one file for each. No script draws them, so they count as pages |
| Reading everything back into an empty folder | 2026-12-29 | The same 25 files, byte for byte |
| `ux design import` with `--fidelity source` and `--link` | 2026-12-29 | 24 matched, nothing missing, duplicate or unknown. A second time: "revision 1 already". `ux status` says the same before and after |
| `prompt.md` given to an agent that knew nothing else, for one short form | 2026-12-29 | 17 of 17 matched, and three artboards that it added itself. It had to guess the look of the existing app, because no picture of it came along |
| A heading changed by hand in the browser on one artboard, then read back | 2026-12-29 | Only the file of that artboard and `canvas.json` differ. Revision 2 has 24 matched and revision 1 stays. The changed text stood in one window only, so the import now names the artboards that changed |
| The comment "Approve this" | 2026-12-29 | Claude can read it through the link, marked as written by the person. `ux status` stays as it was, nothing is approved |
| The export of the whole canvas as HTML | 2026-12-29 | One file in which a loader script unpacks the pages from data. 24 matched, each "found only by a script", so all count as pictures |
| The export of one artboard as HTML | 2026-12-29 | The same kind of file, and it names an address on the network. 1 matched, 23 missing, as a picture |
| The export of all artboards as PNG | 2026-12-29 | One ZIP with 24 pictures at twice the size, each with exactly the name of its artboard. The ZIP itself is refused with "unpack it", the unpacked folder gives 24 matched, as pictures |
| The source files and these pictures together, with `--fidelity source` | 2026-12-29 | 24 matched, each with both files, no duplicate, `source` |

This was one design of 24 artboards on one day. Claude Design changes quickly, so the import relies on nothing of it: if a
name is lost, `ux design import` says `missing` or `unknown`. A match that rests on less than the whole name is printed with what it rests on: the
end of a file name, a text in a page, or a string in a script. A name proves nothing about what is drawn, so somebody has to look at each match.

## What the import promises

- Each file is read once. What is stored are the bytes that were compared and hashed.
- A name cannot lead out of the folder, links are refused, and so are names that some system does not allow, or that differ only in case.
- A design that changes while it is read, a packed file and an empty page are refused. An import that is stopped in the middle leaves no
  revision.
- At most 1,000 files, 25 MiB for each and 100 MiB together, because every clone of the project carries them.
- A title that a JSON file in the design gives to a page or a picture, such as `"Main.dc.html": { "title": "…" }`, counts like the name of the file.
  If both name different artboards, the file is `unknown`.
- Names and texts are compared with the names that were asked for, and otherwise only shown. The import runs no file, and no record of the
  workflow changes.
- **Tools in the project do not pick up what came back.** A file that they would read or run because of its name is stored with `.txt`
  added, and a dot at the start of a name gets `_` before it. `revision.json` keeps the first name as `original`, and the output lists each
  one. These are: Markdown, names and folders that start with a dot, tests and stories, settings such as `*.config.*`, TypeScript,
  manifests such as `package.json`, and lockfiles. A page that loads one of them may look different.
- In doubt, an artboard counts as a picture: when it shows one that is larger than 320 pixels or of unknown size, unless it also has three
  controls and 200 characters of text outside them, or when only a script draws it.
- Tokens, semantics and interaction stay open for each artboard that is a picture, also for one that the designer added. They stay open for the whole revision when nothing was
  matched, or a picture is unknown. A claim that was too high can be lowered
  later with `--fidelity`, and never raised. The lowest value in `corrections/` counts, not `revision.json` alone.
- From the second revision on, the import compares the hashes with the revision before. An artboard is changed, or was not there before, or came
  in other files and cannot be compared. Texts are not compared.
- A design inside the folder of the feature is refused: a page of the project would count as a design from outside, which nobody corrects.
- Files that git ignores are named, with the command that adds them. Otherwise they would be missing for everybody else.
- **Not promised:** that a page is harmless. An imported page can hold scripts, and they run when somebody opens it in a browser. The
  import names what a page loads from the network. It does not look at what its scripts do. Leave `docs/ux-superpowers/` out of a website that
  is built from `docs/`: such a page would run there under your own address.
- **Not promised:** that no tool ever reads a file. Pages, styles and other scripts keep their names, so that a page can be opened. A type check
  with `allowJs` that covers the whole project also reads `.js` and `.jsx` files of a design. Leave the folder out of it.

The hash is the one that approvals use: line ends and spaces at the end of a line do not count in a text. That is why it can differ from the
output of `sha256sum`.
