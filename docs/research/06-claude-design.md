# 06 Claude Design: documented capabilities and what a plugin can drive

Checked 2026-12-28, local Claude Code 2.1.358. Labels: **[DOC]** official page, quoted. **[OBS]** seen in this
session (tool definitions, read-only MCP calls, strings in the local binary): real, but not a published contract.
**[UNK]** nothing found. Nothing was created, published or changed.

Source keys
- CC-ART https://code.claude.com/docs/en/artifacts
- CC-CMD https://code.claude.com/docs/en/commands
- CC-LOG https://code.claude.com/docs/en/changelog
- CC-MCP https://code.claude.com/docs/en/managed-mcp
- CC-SUB https://code.claude.com/docs/en/sub-agents ; CC-SKILL .../skills ; CC-HEAD .../headless ; CC-HOOK .../hooks
- S-START https://support.claude.com/en/articles/14604416-get-started-with-claude-design
- S-MOVE https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude
- S-DS https://support.claude.com/en/articles/14604397-set-up-your-design-system-in-claude-design
- S-ART https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them
- S-SHARE https://support.claude.com/en/articles/9547008-share-artifacts
- S-ADM https://support.claude.com/en/articles/16994751-artifacts-admin-guide-for-team-and-enterprise-plans
- PROD https://claude.com/product/design
- ACAD https://academy.claude.com/tutorials/using-claude-design-for-prototypes-and-ux
- LAUNCH https://www.anthropic.com/news/claude-design-anthropic-labs (launch post, date not checked, partly outdated)
- COMP https://platform.claude.com/docs/en/api/compliance/apps/code/artifacts

## 0. The fact that changes the spec

The standalone product is gone. Claude Design is now a **template (type) of Claude artifact**.
- [DOC S-START] "It's one of the templates you can start an artifact from, so you can use it in any chat, in Claude
  Code, and from the Artifacts tab". "The standalone version of Claude Design closed on December 14, 2026."
- [DOC S-MOVE] "you can no longer read or change its projects through any of these: Its MCP server / A /design-login
  sign-in / /design-sync". "The close doesn't affect using /design in Claude Code to create new designs as artifacts".
- [DOC CC-LOG 2.1.349] "Removed `/design-login`, `/design consent` and `/design revoke`, now that standalone Claude
  Design has closed"; "Changed `/design-sync` to publish only to Design System artifacts".
Any guide, blog or plugin that uses claude.ai/design projects, /design-login or the old MCP server is obsolete.

## 1. Status, plans, surfaces, limits

- Plans [DOC S-START]: "available on Free, Pro, Max, Ultra, Team, and Enterprise plans, and it's on by default."
  From Claude Code the plan must be paid [DOC CC-ART]: "Pro, Max, Ultra, Team, or Enterprise".
- Stage: launch was "research preview" (LAUNCH). September 2026: "in beta on paid plans"
  (https://claude.com/resources/articles/claude-design-stays-on-brand-for-daily-work). Current help page has no stage
  label and I found no GA statement: **[UNK]**. Design systems: "available in beta on Pro, Max, Ultra, Team, and
  Enterprise plans", off by default on Enterprise [DOC S-DS].
- Surfaces [DOC S-START]: conversation, Artifacts tab, Claude Code ("Ask Claude to turn your idea into a design, or
  use /design ... on desktop or in the terminal"), iOS/Android (no sharing changes there).
- Usage: "counts toward the same usage limits as the rest of Claude" [DOC S-START].
- Provider: Anthropic API only; not Bedrock, Google Cloud, Foundry [DOC CC-ART, CC-CMD]. Off if ZDR, CMEK or HIPAA
  is enabled [DOC CC-ART]; S-MOVE and S-ADM describe owner opt-ins for some of these, so treat as "ask the owner".
- Known limits [DOC S-START]: "Claude Design doesn't have version history yet."; inline comments occasionally do not
  appear; simultaneous editing "is still basic and may not work reliably" (ACAD is more positive).

## 2. Commands

| | `/design [brief]` | `/design-sync [hint]` |
|---|---|---|
| Kind [DOC CC-CMD] | bundled **Skill** | bundled **Skill** |
| Does | "Draft UI mockups, screen flows, landing pages, or posters as artboards on one canvas, published as a Claude Design artifact" | "Publish your repo's React design system to claude.ai as a Design System artifact" |
| Version | "v2.1.265 or later" | "v2.1.334 or later, or v2.1.329 or later with feature-flag fetching on" [CC-ART] |
| Auth | claude.ai account through `/login`; API key, gateway token and cloud credentials cannot publish | same |
| Session | artifacts available + Design template on | "A local session"; cloud and `claude remote-control` "can't sync to an artifact" |
| Limits | | 4,080 files, 256 MiB; target must have no public link; first sync "can take a few hours on a large repository" |
| Interaction | none required by the docs | asks to confirm a name, a target, and file replacements ("You can't undo this sync's changes") |
| State in repo | none documented | `.design-sync/artifact.json` (artifact link, commit it), `.design-sync/config.json` |

After a sync "the artifact's page is read-only", so code is the source of truth [DOC CC-ART].

**Headless** [DOC CC-ART]: artifacts are "off by default" in the "Agent SDK, the GitHub Action, and MCP-server
contexts" and "When you run Claude Code with the `-p` flag". No documented switch to turn them on (`enableArtifact: true`
"never overrides" and equals unset). So **no documented CI/headless path**. CC-LOG 2.1.334 only documents
`claude /design-sync` as the first prompt of an *interactive* session.

**Who can invoke**
- [DOC CC-SKILL] "Claude invokes some bundled skills automatically when relevant"; default is both user and Claude;
  a skill with `disable-model-invocation: true` can only be typed (or named in the user's message). The commands page does
  not say which mode `/design` and `/design-sync` use: **[UNK]**.
- [OBS] Neither `design` nor `design-sync` is in the skill listing of this session (main or subagent). That fits
  user-only skills, or skills hidden for another reason. Do not have a plugin skill call `Skill(design)`.
- [OBS] Binary text: /design-sync "Use when the user runs /design-sync or says 'sync my design system to Claude
  Design'"; it stops "with no user to ask", and refuses cloud and remotely driven sessions.
- [DOC] The slash command is not needed for creation: S-START and PROD both say "ask Claude to turn your idea into a
  design". A plugin skill can give Claude exactly that instruction. **This is the safe native path.**
- Subagents [DOC CC-SUB]: a background subagent "keeps every MCP tool" and keeps `Artifact` and `Skill`; it loses
  `AskUserQuestion`. [OBS] this subagent called read-only artifact tools successfully. /design-sync in a subagent:
  [UNK], and it needs a user, so avoid.
- Other commands: `/artifacts` lists, attaches, copies links (interactive UI). No other design command is documented.

## 3. MCP server or connector

- Standalone Claude Design MCP server: closed with the site [DOC S-MOVE].
- **No MCP server, connector URL or public API specific to Claude Design is documented.** The Replit quote on PROD
  ("The Claude Design MCP integration") is a customer quote with no URL, tools or auth; do not rely on it.
- Generic artifact access from Claude Code:
  - [DOC tools-reference] built-in tool **`Artifact`**.
  - [DOC CC-MCP] "the `claude-artifacts` server that Claude uses to publish artifacts", v2.1.337 or later. Only the
    server name is documented. Its tools and URL are not.
  - [OBS] this session has `mcp__claude-artifacts__*` and no `Artifact`; agent definitions also mention `Artifact`,
    `ArtifactComments`, `ArtifactData`, `ArtifactCheck`. So either surface can be present.
  - [OBS] tools relevant here: `guide`, `list_types`, `describe_type`, `create_from_type`, `publish_files`,
    `edit_version`, `list_files`, `read_file`, `get_artifact`, `list_artifacts` (with `type`), `read_comments`,
    `reply_comment`, `resolve_comment`, `watch`, `copy_file`, `upload_asset`.
  - [OBS] `list_types` returned "Design" (slug bcd2878f-a88d-4094-a616-8e39d8a5fd8a) and "Design System"
    (slug 23336be2-ea67-47fa-abc1-ead8c645a326), both `creatable: true` for this account. Never hardcode the slugs.
- Implication: these are Claude's own session tools, undocumented as an integration contract. Instruct in words
  ("create a design from the Design template") and let Claude pick the tool. Do not ship code against tool schemas.

## 4. Inputs and outputs

Inputs
- [DOC S-START] screenshots, images, slide deck or document, code repository, one or several design systems "from a
  GitHub repo, design files, raw uploads, or your local codebase using the /design-sync command". [DOC PROD] DOCX, PPTX,
  XLSX. In Claude Code, Claude also reads the repository directly; "This needs no setup" [DOC ACAD].
- Web capture: documented only in LAUNCH ("web capture tool"). Not in current pages: treat as unknown.

Outputs, all through UI (Share > Export, or the button above an artboard)
- [DOC S-START] HTML, PDF, PNG, ZIP ("More formats"), and "Send to" Canva, Adobe, Miro, Vercel, Replit, Lovable, etc.
- [DOC S-ART] "Designs export as a .zip, PDF, PNG, or standalone HTML". [DOC ACAD] one artboard as "PNG, PDF or HTML
  (.zip)", whole prototype as one HTML page, every artboard in one PDF.
- PPTX: **sources conflict.** PROD says "Export to PPTX, PDF, or HTML"; S-START and S-ART do not list PPTX for
  designs (they list it for Slides); [OBS] the Design type's own reference lists PowerPoint, Figma, SVG file and
  video under "Not there". Assume no PPTX.
- [OBS] ZIP = "Entire project (the source files)"; other exports cover only the open page and omit canvas notes.
- [OBS] Type reference states Claude cannot "press a button, run an export, share". Exports are a human action.

Canvas file format [OBS, from the Design type's shipped instructions, may change without notice]
- `project/canvas.json` index (title, boards with x/y/w/h, order, pages, notes, `designSystems` records with
  `artifact`, `version`, `copiedAt`) + one `project/<Name>.dc.html` per artboard; assets as `/_blob/<id>`.
- Design System: `project/design-system.json`, `tokens.json`, `README.md`, `components/*`, `assets/*`, `fonts/*`. Token shape is **not** DTCG: "A name-to-value MAP (the DTCG / W3C token
  format ...) is valid JSON the page CANNOT read". Our DTCG tokens would need conversion.

Handoff to Claude Code
- [DOC S-START] "open the menu under the design's name and choose 'Hand off to Claude Code.'"
- [DOC ACAD] "Claude Code can open a prototype made in Claude Design. An engineer can then build from the actual
  artboards and the components in them". Other session: "give the engineer edit access to the design. In Claude Code,
  inside the repository, they paste the design's link and ask Claude to implement it." Tips: name artboards and
  components clearly ("Claude Code reads those names"), write decisions "in a note on the artboard, where Claude Code
  can read it".
- "Handoff bundle" appears only in LAUNCH ("packages everything into a handoff bundle"). **Contents and format are
  not documented anywhere I found**, and that post describes the closed product. Do not parse a "bundle".

## 5. Revisions, comments, sharing, approvals

- Comments [DOC CC-ART]: "You can have Claude read their comments and reply to them" (v2.1.221+). Claude "can reply to
  or resolve only a thread you activated" (Send to Claude / `@claude`). Auto-watch after publishing (v2.1.228+).
  Off switches: `CLAUDE_CODE_ARTIFACT_COMMENTS=0`, `CLAUDE_CODE_ARTIFACT_COMMENTS_AUTOREACT=0`.
- Sharing: manual only. "open the artifact in your browser and use the Share control" [DOC CC-ART]. [OBS] server
  instructions: "This server cannot change who can see an artifact".
- Approvals: no approval or sign-off state on a design is documented. (S-ADM/CC-LOG "artifact approval" is an
  organization permission to publish, not design approval.) **Unavailable: the plugin must own it.**
- Hooks: [DOC CC-LOG 2.1.325] permission rules "and hooks for the Artifact tool" apply. `PostToolUse` matchers
  `Artifact` and `mcp__claude-artifacts__.*` follow the documented MCP matcher pattern [DOC CC-HOOK].
- Two gotchas for our plugin [DOC CC-LOG]: 2.1.327 "in organizations that require it for each new artifact: an artifact
  that only a plugin created or allowed can be refused" (so the user must ask/approve); 2.1.301 a PreToolUse hook on
  Edit/Write makes Claude edit the file, then republish instead of one-step publish. Our hooks cover Edit/Write, so
  design source files under the scratchpad must not be blocked by the implementation gate.

## 6. What can identify an approved revision

- URL: stable, **not immutable**. "Claude publishes again to the same URL" [DOC CC-ART]; canvas edits "save
  automatically" [DOC CC-CMD]. A link alone never proves what was approved.
- Version ids: [DOC COMP] Enterprise Compliance API returns `published_version_id` and `versions[].id`, but "Up to
  roughly 20 most-recently-published versions (older versions are not retained)"; its ZIP has `files.json` with
  `sha256` per file. Admin/compliance key required; not a plugin path.
- [OBS] `get_artifact` returns slug, version id, URL, read mode; publishes need `base_version`; `list_files` gives
  "path, size, content_type and sha256" per file. Usable opportunistically, never required.
- [UNK] whether each hand edit on the canvas produces a new version id; whether old versions can be read from Claude
  Code (no tool parameter for it seen); output format of the built-in `Artifact` tool.
- S-START "doesn't have version history yet" [DOC]. ACAD offers "Duplicate" from the title menu as a safe copy.
- **Recommendation**: approved revision = files stored in our repo (ZIP export or files read from the canvas, plus PNG
  per artboard) + our own SHA-256 manifest + artifact URL + version id if visible + timestamp. Before a gate or
  handoff, re-read and compare hashes; a difference invalidates the approval. Optional: ask the user to Duplicate the
  approved canvas as a frozen copy.

## 7. Capability detection without inventing an API

There is no documented "is Claude Design available" call. Combine, stop at the first hard negative:
1. Hard negatives a script/hook can read: `claude --version` (<2.1.265 no /design; <2.1.334 no reliable sync);
   `CLAUDE_CODE_DISABLE_ARTIFACT=1`; `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`; `enableArtifact: false` or
   `disableArtifact: true`; `Artifact` in `permissions.deny`; third-party provider; `CLAUDE_CODE_REMOTE=true` (blocks
   sync only). All documented [CC-ART, env-vars]. These prove absence only, never presence.
2. Claude checks its own tool list for `Artifact` or the `claude-artifacts` server (tools may be deferred behind
   ToolSearch, and a disconnected server is not absence).
3. Documented probe [CC-ART]: "To see which ones your session has, ask Claude to list the artifact templates available
   to you." Design listed = creation available; Design System listed = systems available. Read only.
4. In stream-json runs, `system/init` lists `tools`, `mcp_servers` [DOC CC-HEAD] and `slash_commands` [DOC Agent SDK
   skills page]. Useful for our tests.
5. Otherwise ask the user once, record result with `checked_at`, version and evidence, and default to `manual`.
Hooks cannot decide alone: no documented hook input field lists tools, and SessionStart hooks run before MCP servers are
available to hooks [DOC CC-HOOK]. Detection belongs in a skill; hooks only read the stored result.
Publishing is outward: probing must never create a canvas to test.

## 8. Relation to artifacts: the bridge

Claude Design output **is** an artifact, so the documented bridge is the artifact feature of Claude Code: create by
asking Claude (or /design), update by URL, read comments by URL, implement by pasted link. Fallback when the Design
template is missing but artifacts work: a plain HTML artifact ("Mock up", "Compare alternatives" in CC-ART).
Fallback when artifacts are off: local HTML files. Both still go through the same review and gates.
[OBS] caveat: `list_files`/`read_file` serve a typed artifact "only to the user who owns it"; a colleague's canvas needs
an approval-prompted read tool or an export. ACAD says edit access is required for link handoff.

## 9. Provider contract

Status values: native (documented and usable by Claude in an interactive session), manual, unavailable.

| # | Capability | Status | Evidence and limits |
|---|---|---|---|
| 1 | Capability detection | native, composite | documented "ask Claude to list the artifact templates" + documented env/settings/version negatives; no dedicated API |
| 2 | Design system sync | native, **user-typed** `/design-sync` | React repos, local interactive session, v2.1.334+. Plugin prepares and tells the user; invoking it from a skill is unproven. Non-React: ask Claude to build a Design System from code/files (documented in S-DS "From a chat", and "Sync from GitHub" in https://academy.claude.com/tutorials/create-a-design-system-with-claude) |
| 3 | Structured brief generation | native to our plugin | needs nothing from Claude Design; `/design` takes free text, no documented schema |
| 4 | Design creation request | native | S-START "Ask Claude to turn your idea into a design, or use /design". Not in `-p`, SDK, CI, third-party providers |
| 5a | Import design source back into Claude Code | native | paste link; "Claude Code can save the page's full source to a local file" (CC-ART, stated for artifacts generally) |
| 5b | Export PNG/PDF/HTML/ZIP | manual | UI only, Share > Export |
| 6 | Revision tracking | manual (plugin-owned ledger) | "doesn't have version history yet"; version ids and sha256 only observed, record when present |
| 7 | Review feedback | native | read/reply to comments by URL, v2.1.221+; replies only on threads sent to Claude; otherwise paste feedback |
| 8 | Approval status | unavailable | nothing documented; plugin gate records only |
| 9 | Engineering handoff | native by link; manual by menu | ACAD link flow; "Hand off to Claude Code" is a UI item; bundle format undocumented |

In headless/CI, rows 2, 4, 5a, 7 and 9 fall back to manual or stored files (artifacts off by default).

## 10. Manual bridge (loses no context)

All state in the repo, nothing in the conversation. Folder and field names below are proposals for our design, not a
Claude Design format.
1. **Freeze the request**: write a request record: feature id, request id, gate state, source artifact paths + hashes
   (brief, blueprint, flows, wireframes, copy, tokens), required screens × states × breakpoints, constraints,
   acceptance checks, and the next step to resume.
2. **Generate one self-contained prompt**: goal, audience, layout, content (the four parts S-START recommends), design
   system by name, final copy, token values, screen/state list with **mandatory artboard names carrying our IDs**
   (e.g. `CHK-02-error`), accessibility rules, and "write the request id and decisions as a note on the canvas".
   Names and notes are what Claude Code reads back (ACAD), so IDs survive the round trip.
3. **Attachment list**: exact files to upload (wireframes, screenshots, token file, documents).
4. **Tell the user the clicks**: claude.ai > Output > Design (or Artifacts > Design template), paste, attach. Set the
   state to `awaiting_external_design` and stop cleanly.
5. **Accept any return**, best first: design link; ZIP + PNG per artboard; HTML; PDF; screenshots only. Store it in an
   inbox for that request, treat it as untrusted data, never execute it.
6. **Reconcile**: match artboards to IDs; list missing screens/states; record fidelity (`source`, `html`, `image`).
   Image-only returns cannot prove tokens, semantics or interaction, so those checks stay open rather than pass.
7. **Record a revision**: number, SHA-256 of each file, URL, version id if visible, importer, time, parent revision.
8. **Review and iterate**: findings by artboard ID; generate a delta prompt ("change only ..."), new revision, same request.
9. **Approve**: gate record points to the manifest hash, not the URL. Any later change requires reapproval.
10. **Handoff**: package approved files + manifest + spec + link; compare hashes again before implementation.
Resume = read the request record and compare hashes, so a new session, compaction or another person can continue.
The native path should write the same records, so switching provider mid-feature is safe.

## 11. Unknown list

- Release stage of Claude Design today. Whether /design or /design-sync is model- or subagent-invocable.
- Any supported way to enable artifacts in `-p`/CI. `/design` prompt behaviour with a long structured brief (not run).
- Handoff bundle contents; what "Hand off to Claude Code" does technically.
- Version id semantics for canvas hand edits; reading old versions from Claude Code.
- Exact ZIP layout from the UI export (not exported). PPTX for designs (sources conflict). Web capture today.
- Published schema or stability promise for `claude-artifacts` tools and the `.dc.html` / `canvas.json` format.
