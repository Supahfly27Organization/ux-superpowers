# Mission: Create UX Superpowers

> **Extended by [frontend-engineering-extension.md](frontend-engineering-extension.md).**
> Read both files together. Where they differ, the extension takes precedence. It raises the totals to
> 24 skills (17 + 7), 10 agents (6 + 4) and 20 hook responsibilities (12 + 8, reusing handlers where possible),
> and adds gates F0–F6 alongside G0–G6.
>
> Later decisions are in [decisions.md](decisions.md) and take precedence over both files.

Act as a principal UX architect, senior product designer, AI agent architect, and Claude Code plugin engineer.

Your mission is to design and implement a production-grade, open-source Claude Code plugin named `ux-superpowers`.

This must not be a simple collection of prompts. It must be a systematic, enforceable UX/UI development methodology with composable skills, specialized agents, lifecycle hooks, persistent workflow state, quality gates, and integrations.

## 1. Product vision

UX Superpowers must complement two existing frameworks:

- Product Superpowers: product discovery, strategy, requirements, PRDs and user stories.
- Superpowers: software design, architecture, planning, implementation, TDD and engineering verification.

UX Superpowers owns the user experience and user interface design lifecycle between product requirements and software implementation.

It must also participate in post-implementation verification.

The intended lifecycle is:

Product Superpowers → UX Superpowers → Claude Design → UX Review → Engineering Handoff → Superpowers → Implementation → UX Verification.

The framework must support human-assisted development today and automated AI software factories in the future.

Use the installed Superpowers methodology to develop this plugin. Investigate the problem, propose the architecture, prepare an implementation plan, write tests and then implement it.

## 2. Mandatory upstream research

Before implementing anything, investigate these repositories thoroughly:

- https://github.com/obra/superpowers
- https://github.com/guhcostan/product-superpowers
- https://github.com/anthropics/knowledge-work-plugins
- https://github.com/anthropics/skills
- https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- https://github.com/pbakaus/impeccable
- https://github.com/garrytan/gstack
- https://github.com/Owl-Listener/designer-skills
- https://github.com/ghaida/intent
- https://github.com/cuellarfr/design-skills
- https://github.com/richhemsley3/claude-design-skills
- https://github.com/vercel-labs/agent-skills
- https://github.com/microsoft/playwright
- https://github.com/dequelabs/axe-core

Also read the current official documentation:

- https://code.claude.com/docs/en/hooks
- https://code.claude.com/docs/en/plugins-reference
- https://claude.com/product/design
- https://support.claude.com/en/articles/14604416-get-started-with-claude-design

Inspect actual skill files, scripts, agent definitions, hooks, workflows, manifests, licenses, dependencies and tests.

Do not base the assessment solely on repository READMEs or GitHub stars.

For each relevant upstream skill, evaluate:

1. Functional coverage.
2. Community adoption.
3. Maintenance activity.
4. Methodological quality.
5. Licensing.
6. Security and dependency risks.
7. Compatibility with Claude Code.
8. Suitability for autonomous execution.
9. Token consumption.
10. Quality and completeness of generated outputs.

Create `docs/upstream-research.md` and `docs/skill-selection-matrix.md`.

Prefer adapting proven reusable skills over reinventing them. Do not blindly copy complete upstream projects or include unnecessary dependencies.

Pin reused upstream material to reviewed versions or commits. Preserve applicable attribution, licenses and notices. Do not assume repository-level licensing automatically covers every individual asset or skill.

## 3. Skill architecture

Implement the following 17 skills.

Each skill must have a clear responsibility, a `SKILL.md` file, descriptive activation conditions, input and output contracts, prerequisite checks, evaluation criteria, examples, and references loaded only when necessary.

### using-ux-superpowers

Purpose: orchestrate the complete UX methodology.

Use the Superpowers orchestration and skill-routing methodology as inspiration.

Responsibilities:

- Detect the applicable workflow.
- Load existing project context.
- Select relevant skills.
- Enforce prerequisites.
- Manage gates and review cycles.
- Coordinate with Product Superpowers and Superpowers.
- Avoid unnecessary UX work on unrelated engineering tasks.

### ux-brief

Convert an approved PRD or feature request into an actionable UX brief.

Include user objectives, business requirements, target platforms, constraints, success criteria, risks, assumptions and scope.

Use Intent's `strategize` skill as a reference.

Do not repeat product discovery when approved product artifacts already exist.

### ux-research

Plan and synthesize user research, personas, Jobs to Be Done, behavioral findings, pain points and user needs.

Use Anthropic's `user-research` and cuellarfr's research methodology as candidate sources.

Clearly distinguish observed facts, supplied research, assumptions and simulated findings.

Never fabricate research participants, interview results or user testing evidence.

### ux-blueprint

Generate an application-level design blueprint covering the screen inventory, user roles, navigation model, core experiences, feature dependencies and design priorities.

Use Intent's `blueprint` and Claude Design Skills as references.

Produce traceability from requirements and user stories to screens and flows.

### information-architecture

Design navigation, taxonomy, content hierarchy, search, browsing and information discovery.

Use Intent's `organize` skill and suitable Designer Skills modules.

Support web, mobile, desktop and enterprise applications.

### user-flow-design

Design end-to-end task flows, happy paths, alternatives, decision points, entry points, exit points and failure recovery.

Use Intent's `journey` skill.

Produce both human-readable Mermaid diagrams and machine-readable flow definitions.

### interaction-design

Define interface behavior and state transitions.

Use Intent's `fortify` and relevant Designer Skills interaction modules.

Cover loading, empty, error, success, disabled, permission-denied, offline, partial-data and destructive-action states.

Include responsive behavior, keyboard interactions, focus management, feedback, recovery and undo where appropriate.

### wireframe-design

Produce low-fidelity structural designs before visual styling.

Use Intent's `wireframe` skill as a candidate.

Generate screen-level specifications and wireframes linked to approved flows.

Do not proceed to visual styling when essential structural decisions remain unresolved.

### ux-writing

Define all user-facing content, including labels, instructions, calls to action, validation messages, errors, confirmations, onboarding and empty states.

Use Anthropic's UX Writing skill.

Support localization, RTL layouts, language expansion, tone and accessible content.

### design-system

Manage the application's design system.

Use UI/UX Pro Max, Anthropic Design System Management and gstack Design Consultation.

Define or reuse:

- Design tokens.
- Primitive and semantic colors.
- Typography.
- Spacing.
- Layout grids.
- Responsive breakpoints.
- Component inventories.
- Component variants and states.
- Iconography.
- Motion.
- Themes.
- Accessibility requirements.

Existing approved design systems must take precedence over newly generated recommendations.

### visual-design

Create a coherent visual direction that matches the product, users and brand.

Use Anthropic Frontend Design, gstack Design Consultation and Impeccable as candidate sources.

Explore meaningful alternatives before choosing a direction when appropriate.

Avoid generic AI-generated UI patterns and unnecessary decoration.

Do not sacrifice usability or accessibility for novelty.

### prototype-design

Create high-fidelity mockups and interactive prototypes.

Claude Design must be the preferred design provider whenever its supported capabilities are available.

Use Impeccable for visual refinement where appropriate.

Implement an explicit provider abstraction so that future Figma or other design integrations can be added without changing the core workflow.

The skill must generate complete structured design briefs, manage prototype revisions, import available artifacts and track design approval.

### ux-critique

Perform independent, evidence-based UX and visual design reviews.

Use Impeccable Critique, gstack Plan Design Review and Anthropic Design Critique.

Evaluate usability, hierarchy, cognitive load, consistency, error prevention, user control, navigation, design-system conformance and visual quality.

Produce prioritized findings with severity, affected screens, evidence, rationale and specific recommendations.

The reviewer must be independent from the designer.

### accessibility-review

Review designs and implementations against WCAG 2.2 AA where applicable.

Use Anthropic Accessibility Review, Vercel Web Design Guidelines and axe-core.

Include visual contrast, keyboard navigation, focus order, accessible names, screen reader semantics, motion sensitivity, touch targets, text resizing and responsive behavior.

Clearly distinguish automated checks from manual checks. Never claim full WCAG conformance based only on automated scans.

### usability-testing

Generate and execute appropriate usability evaluation plans.

Use Anthropic User Research and Intent Evaluate.

Support task-based testing, cognitive walkthroughs, heuristic evaluations and real user research when data or participants are available.

Define success criteria and measurements.

Clearly label AI-based evaluations as simulations rather than real user research.

### design-handoff

Generate implementation-ready design contracts.

Use Anthropic's `design-handoff` skill.

Include screen specifications, layout rules, design tokens, component definitions, state matrices, interactions, responsive behavior, accessibility criteria, approved prototype references and requirement traceability.

Map each design requirement to verifiable engineering acceptance criteria.

Integrate with Product Superpowers and Superpowers without modifying their internal files.

### ux-verification

Verify implemented applications against approved UX artifacts.

Use Microsoft Playwright, Impeccable, Vercel Web Design Guidelines and axe-core where appropriate.

For web applications, support real browser execution, screenshots, interaction tests, visual regression, accessibility checks, responsive testing and error-state verification.

Provide extensible verification adapters for native mobile and desktop applications.

Do not rely solely on static source code analysis to declare a design correct.

## 4. Claude Design integration

Claude Design is the preferred high-fidelity design and prototyping engine.

UX Superpowers must control the design process; Claude Design must execute the visual design specification.

Investigate current documented Claude Design capabilities, including `/design`, `/design-sync`, artifact exports, existing design systems and engineering handoff.

Do not invent APIs or MCP tools.

Implement a provider contract supporting:

- Capability detection.
- Design system synchronization where supported.
- Structured design brief generation.
- Design creation requests.
- Artifact import and export where supported.
- Revision tracking.
- Review feedback.
- Approval status.
- Engineering handoff.

Support two modes:

1. Native Claude Design integration using available documented capabilities.
2. Manual artifact bridge when automated integration is unavailable.

The manual bridge must generate an actionable Claude Design prompt, accept returned screenshots or exported design artifacts, and resume the workflow without losing context.

Create `docs/claude-design-integration.md` explaining exactly which capabilities are implemented, which are manual and which remain unavailable.

## 5. Workflow modes

Implement four composable workflows:

### Greenfield

The complete UX lifecycle for a new product.

### New feature

Reuse existing product and design artifacts. Design and validate only affected experiences.

### Redesign

Audit current UX, identify problems, propose alternatives and validate revised experiences.

### Audit

Evaluate an existing UI without modifying it unless explicitly requested.

Also support direct invocation of an individual skill when the complete workflow is unnecessary.

Backend-only tasks must bypass the UX workflow.

## 6. Approval gates

Implement persistent, explicit gates:

- G0: Product requirements accepted.
- G1: UX brief and blueprint approved.
- G2: Information architecture, flows and wireframes approved.
- G3: Visual system and prototype approved.
- G4: Independent UX, accessibility and usability reviews completed according to project policy.
- G5: Engineering handoff accepted.
- G6: Implemented UX verified.

Support configurable human and automated approval policies.

Record approver identity, approver type, timestamp, artifact version, evidence, scope and decision.

Support rejection, revision, waiver, reapproval and invalidation.

Automated reviewers must not impersonate human approvers.

Do not advance a gate merely because an artifact exists. Verify its schema, required fields, dependencies, revision and approval record.

Critical issues must block advancement. Waivers must be explicit, justified and auditable.

## 7. Lifecycle hooks

Implement lifecycle hooks using the current official Claude Code specification.

Required hooks:

### SessionStart — ux-bootstrap

Load the methodology, detect the project, restore workflow state and check for existing UX artifacts.

### UserPromptSubmit — ux-task-router

Identify relevant UX tasks, inject the appropriate context and recommend the correct skill or workflow.

Avoid activating on unrelated work.

### PreToolUse — ux-implementation-gate

Prevent applicable production UI implementation when required UX gates have not passed.

Allow design artifacts, prototypes, documentation, exploratory work and unrelated backend development.

Scope checks to affected files and feature IDs.

### PreToolUse — design-system-protection

Detect attempted changes to approved design tokens, component contracts or protected design artifacts.

Require an appropriate revision workflow rather than silently modifying approved designs.

### PreToolUse — ux-release-gate

Block supported PR or release operations when required UX quality evidence is missing.

Document limitations and provide equivalent CI verification because actions can also occur outside Claude Code.

### PostToolUse — ux-artifact-tracker

Detect relevant artifact modifications, update revision metadata and record workflow events.

### PostToolUse — ux-change-detector

Invalidate affected approvals when material inputs change.

Invalidate only dependent artifacts and gates, not the entire project.

### SubagentStart — ux-agent-context

Supply UX subagents with their role, permitted tools, assigned skills, approved artifacts and expected deliverables.

### SubagentStop — ux-agent-validation

Check specialist outputs against their required contracts and report missing or invalid deliverables.

### TaskCompleted — ux-task-gate

Prevent applicable UX tasks from being marked completed without required evidence when this hook is supported.

Provide a compatibility fallback for older Claude Code versions.

### PreCompact — ux-context-preservation

Ensure workflow state, open findings, pending approvals and current artifact references survive context compaction.

### Stop — ux-completion-gate

Validate explicit completion claims.

Do not block legitimate pauses for clarification, external dependencies or user approval.

Prevent infinite continuation loops by respecting `stop_hook_active`, bounded retries and persistent blocker state.

## 8. Hook engineering requirements

Hooks must be deterministic where possible.

Use scripts to enforce objective checks rather than using LLM judgment for every event.

Use LLM review only where qualitative judgment is genuinely necessary.

All hooks must:

- Be scoped to relevant projects and tasks.
- Follow documented event-specific input/output schemas.
- Fail safely and report actionable errors.
- Be idempotent.
- Support concurrent agents and worktrees.
- Have bounded execution times.
- Avoid leaking credentials or sensitive information.
- Preserve existing user permissions.
- Avoid modifying the settings of other installed plugins.
- Support Windows, Linux and macOS.
- Avoid unapproved network calls and automatic dependency installation.

Choose an appropriate cross-platform runtime after evaluating available dependencies.

Document the distinction between workflow enforcement hooks and actual security boundaries.

## 9. Specialized agents

Create the following specialized agents:

- ux-researcher.
- ux-architect.
- ui-designer.
- ux-content-designer.
- ux-reviewer.
- ux-qa.

Each agent must have clearly defined responsibilities, relevant skill references, allowed tools, input contracts, output contracts and completion criteria.

Avoid loading the entire skill collection into every agent.

Use isolation or restricted agent configurations where supported by the runtime.

Review agents must be independent of the agents whose work they evaluate.

Prevent the same agent from creating an artifact and independently approving its quality.

## 10. Persistent UX artifacts

Use Markdown for human-readable specifications and JSON or YAML for machine-readable workflow state.

Create standardized artifacts for:

- UX brief.
- Research and evidence.
- UX blueprint.
- Information architecture.
- Screen inventory.
- User flows.
- Wireframes.
- Interaction states.
- UX copy.
- Design system.
- Design tokens.
- Component contracts.
- Prototype manifest.
- Design critique.
- Accessibility review.
- Usability evaluation.
- Design handoff.
- Implementation verification.
- Approval records.

Assign stable identifiers to requirements, flows, screens, components, findings and verification cases.

Maintain traceability:

Requirement → User story → Flow → Screen → Component → Acceptance criteria → Test evidence.

Define JSON schemas for machine-readable artifacts.

Keep workflow state independent from Claude's conversational memory.

Use atomic writes and appropriate concurrency controls so multiple agents can work without corrupting project state.

## 11. Compatibility with other Superpowers frameworks

Investigate how Product Superpowers and Superpowers discover skills, execute workflows and enforce gates.

Consume their existing outputs instead of duplicating their responsibilities.

Provide explicit integration contracts for:

- Receiving approved PRDs.
- Receiving user stories.
- Returning UX acceptance criteria.
- Returning implementation-ready specifications.
- Starting engineering planning.
- Responding to requirements changes.
- Responding to implementation deviations.

Do not fork or modify the installed plugins as an integration mechanism.

Do not claim that hook ordering is deterministic across independently installed plugins.

Detect and report conflicts between workflows.

The plugin must also work standalone when the other frameworks are unavailable.

## 12. Extensibility for an AI software factory

Design UX Superpowers so it can eventually be orchestrated by an external autonomous development platform.

Expose machine-readable workflow state and events, including:

- Workflow started.
- Skill started.
- Artifact created.
- Artifact revised.
- Review requested.
- Review passed.
- Review failed.
- Approval required.
- Gate passed.
- Gate invalidated.
- Workflow paused.
- Workflow completed.

Support configurable approval policies, retry limits, agent roles, timeouts and human escalation.

Do not tightly couple the core methodology to Claude conversation state or Claude Design.

Keep platform-specific integrations behind adapters.

## 13. Repository structure

Create a professional plugin repository containing:

- `.claude-plugin/plugin.json`
- `.claude-plugin/marketplace.json`, where appropriate.
- `skills/`
- `agents/`
- `hooks/hooks.json`
- `scripts/`
- `providers/claude-design/`
- `providers/manual/`
- `workflows/`
- `schemas/`
- `templates/`
- `references/`
- `config/`
- `tests/`
- `evals/`
- `docs/`
- `README.md`
- `LICENSE`
- `THIRD_PARTY_NOTICES.md`

Use progressive disclosure in skill definitions to reduce token consumption.

Keep orchestration rules separate from domain knowledge and project-specific context.

## 14. Testing and evaluation

Create automated tests for:

- Skill routing.
- Workflow transitions.
- Hook input and output contracts.
- Gate enforcement.
- Artifact schema validation.
- Approval lifecycle.
- Approval invalidation.
- Concurrent state updates.
- Session restoration.
- Context compaction.
- Missing dependency handling.
- Compatibility with Product Superpowers and Superpowers.
- Claude Design availability and fallback.
- Backend-only task bypass.
- Legitimate user-input pauses.
- Infinite-loop prevention.
- Attempted premature completion.

Create realistic behavioral evaluations for:

1. A greenfield SaaS dashboard.
2. A mobile application.
3. An existing enterprise application receiving a new feature.
4. A UI redesign.
5. An accessibility audit.
6. A backend-only bug fix.
7. An approved user flow being materially changed.
8. A developer attempting to bypass design approval.
9. A prototype failing independent critique.
10. Claude Design being unavailable.

Evaluate the selected upstream skills before incorporating them. Use repeatable test cases and measurable criteria rather than repository popularity alone.

Do not report tests as successful unless they have actually run.

## 15. Delivery process

Execute the project in these phases:

1. Upstream repository research.
2. Skill selection and licensing analysis.
3. Product requirements and architecture.
4. Workflow and state-machine design.
5. Skill input/output contract definitions.
6. Hook design.
7. Claude Design integration design.
8. Proposed repository structure.
9. Implementation plan.
10. Implementation using TDD.
11. Integration testing.
12. Behavioral evaluation.
13. Installation documentation.
14. Final independent code and design review.

At the end, deliver:

- A working installable Claude Code plugin.
- Architecture documentation with Mermaid diagrams.
- A complete skill inventory and upstream provenance matrix.
- Hook documentation.
- Claude Design integration documentation.
- Configuration and approval policy documentation.
- Example projects and workflows.
- Automated tests and evaluation results.
- Installation and uninstallation instructions.
- Known limitations.
- A roadmap for supporting other agent runtimes, including Codex and GitHub Copilot CLI.

Prioritize reliability, maintainability, interoperability, security and workflow quality over the number of features.

Begin with the upstream research and architectural analysis. Present the findings and proposed architecture for approval before implementing the plugin.
