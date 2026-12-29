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
| 4. Ask for a design | Native. Manual without the template or without a person | Claude creates it from `prompt.md` after a "yes", or a person hands `prompt.md` over | From a conversation, from the Artifacts tab, or with `/design` in Claude Code 2.1.265 or later [S, C] |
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
in the Agent SDK and in GitHub Actions, and an organization can turn them off [A]. In all these cases the route is manual. The plugin
does not try to work it out from versions and settings: what the session lists is what counts.

## What was tried

| | Tried | Result |
|---|---|---|
| Listing the templates in a session | 2026-12-29 | "Design" and "Design System" are listed. Nothing was created |
| `ux design request` and `ux design import` with files made by hand | 2026-12-29 | Covered by `tests/design-request.test.cjs` and `tests/design-return.test.cjs` |
| A design made in Claude Design from `prompt.md`, read back and imported | Not yet | It publishes a private artifact, so it is done together with the owner of the project |

Until the last one is done, these are assumptions: that artboards keep the names from the prompt, that the names are in the file names or in
the pages of an export, and that Claude can read all files through the link. If a name is lost, `ux design import` says `missing` or
`unknown`. It never guesses.

## What the import promises

- Each file is read once. What is stored are the bytes that were compared and hashed.
- A name cannot lead out of the folder, links are refused, and so are names that some system does not allow, or that differ only in case.
- A design that changes while it is read, a packed file and an empty page are refused. An import that is stopped in the middle leaves no
  revision.
- At most 1,000 files, 25 MiB for each and 100 MiB together, because every clone of the project carries them.
- Names and texts are compared with the names that were asked for, and otherwise only shown. No file is run, and no record of the workflow
  changes.
- **Not promised:** that a page is harmless. An imported page can hold scripts, and they run when somebody opens it in a browser. The
  import names what a page loads from the network. It does not look at what its scripts do.

The hash is the one that approvals use: line ends and spaces at the end of a line do not count in a text. That is why it can differ from the
output of `sha256sum`.
