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
