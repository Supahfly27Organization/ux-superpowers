# Record the result of the check

For the main session, after `ux-qa` has returned its findings and its verdict. `ux <args>` means
`node "${CLAUDE_PLUGIN_ROOT}/scripts/ux.cjs" <args>`.

1. Each finding: `ux finding <feature>`, as step 5 of
   [file formats](../../../orchestration/using-ux-superpowers/references/file-formats.md#5-design) says.
2. The verdict that `ux-qa` gave, always, also with a report: passed tests alone would make a `pass` of its `fail`.
   `ux evidence <feature> ux-verification --tool playwright --report <path> --verdict <verdict> --by ux-qa:<agent-id>`.
   The tool refuses `--tool` without `--verdict`. Without a report, leave out `--tool` and `--report`. A `pass` without a report counts
   only in work without criteria.
   Add `--source` with each stored picture that the reviewer compared with the prototype, and no other. Without them the tool gives no
   `pass`, and `ux check` reports a picture that changes later.
3. After a `fail`: correct each finding that means `fail`, then start the next round. After the third in a row, stop:
   [review rounds](../../../orchestration/using-ux-superpowers/references/review-rounds.md).
   With `"enforcement": "block"`, an open critical finding also refuses the edit that solves it. If the person agrees, record all critical
   findings first, run `ux waive <feature> design --reason "<finding-id> is being corrected" --until <date>` with a near date, and give them the line to
   type as a message of its own: `/ux-superpowers:approve <code>`. Never record the finding as `fixed` before it is.

## When the design itself is wrong

A critical or major finding, an unmet criterion, a contradiction to the `SCR` node or a failure of WCAG A or AA is a `fail`, also when
the approved prototype has it. The way out is a changed design, or a person who decides to leave a major finding as it is: only then
`ux finding <feature> --id <finding-id> --status wont-fix --reason <who decided it, and why>`. The reviewer lists each one that it let
pass for this reason. One that does not say which person decided it counts as open.
