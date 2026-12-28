# Scope Extension: Production Frontend Engineering

Extend the previously defined UX Superpowers specification.

UX Superpowers must cover the complete client application lifecycle, from UX discovery to production frontend implementation and verification.

The plugin must contain 24 primary skills: the original 17 skills and seven additional frontend engineering skills.

## 1. Architectural principle

Do not reinvent Superpowers.

Superpowers remains responsible for general software engineering methodology, architecture planning, TDD, debugging, implementation workflows and code review.

UX Superpowers provides the specialized methodology and domain knowledge necessary for UX/UI design and frontend engineering.

Separate the plugin into three independently usable modules:

- UX/UI Design.
- Frontend Engineering.
- Workflow Orchestration.

A project must be able to use either module independently or execute the complete design-to-production workflow.

## 2. Additional upstream research

Investigate the following repositories and their actual skill implementations:

- https://github.com/vercel-labs/agent-skills
- https://github.com/figma/mcp-server-guide
- https://github.com/openai/skills
- https://github.com/angular/angular
- https://github.com/vuejs-ai/skills
- https://github.com/dotnet/maui
- https://github.com/microsoft/playwright
- https://github.com/anthropics/skills
- https://github.com/pbakaus/impeccable

Read the official architecture, security, testing and performance documentation for supported frontend technologies.

Evaluate each candidate skill's quality, license, maintainability, security, framework version support, adoption and compatibility.

Prefer official and widely adopted skills.

Do not fabricate upstream skills that do not exist. Where suitable skills are unavailable, create original skills grounded in official technical documentation.

## 3. Additional frontend engineering skills

### frontend-architecture

Responsibilities:

- Detect the application's framework and architecture.
- Define application structure.
- Establish component and feature boundaries.
- Define routing and navigation implementation.
- Define dependency management.
- Establish state management strategy.
- Define presentation and business logic separation.
- Preserve existing architectural conventions.
- Produce a frontend architecture document.

Integrate with Superpowers architecture and planning skills.

### component-development

Responsibilities:

- Implement reusable production UI components.
- Apply approved design tokens.
- Implement component variants and interaction states.
- Preserve accessibility requirements.
- Reuse existing components before creating new ones.
- Follow framework-specific component patterns.
- Document component contracts.
- Generate appropriate component tests.

Use Vercel Composition Patterns, Anthropic Frontend Design and framework-specific skills as upstream candidates.

### design-to-code

Responsibilities:

- Consume approved Claude Design artifacts.
- Import available screenshots, exported HTML, prototype references and design specifications.
- Map approved design elements to existing production components.
- Implement missing components.
- Translate design tokens to the target frontend technology.
- Preserve layout, interactions, accessibility and responsiveness.
- Verify the implementation against the approved design.

Use Figma's Design to Code and OpenAI's Figma Implement Design workflows as methodological references.

Claude Design must remain the preferred design provider.

Do not blindly copy prototype HTML or generated code into production.

Prototype artifacts are design references, not necessarily production-quality source code.

### client-state-management

Responsibilities:

- Define local presentation state.
- Define shared application state.
- Define server data caching.
- Handle asynchronous operations.
- Manage synchronization and invalidation.
- Implement optimistic updates where appropriate.
- Handle lifecycle and cleanup.
- Avoid unnecessary global state.
- Support offline behavior when required.

Select patterns based on the project's framework and existing architecture rather than imposing a universal state management library.

### api-integration

Responsibilities:

- Consume approved API contracts.
- Generate typed API clients where appropriate.
- Implement authentication integration.
- Handle loading, errors, retries and cancellation.
- Implement pagination and filtering.
- Manage caching and invalidation.
- Handle concurrent requests and race conditions.
- Provide mock services for development and testing.
- Verify API contract compatibility.

Never hardcode credentials or sensitive information in frontend code.

Never treat client-side validation or authorization as a replacement for backend enforcement.

### frontend-performance

Responsibilities:

- Define measurable performance budgets.
- Measure rendering performance.
- Detect excessive re-rendering.
- Optimize asset loading.
- Optimize application startup.
- Reduce unnecessary network requests.
- Optimize list and table rendering.
- Detect memory leaks.
- Apply platform-specific performance recommendations.
- Produce evidence-based performance reports.

Use Vercel React Best Practices and framework-specific documentation.

Do not apply speculative optimizations without evidence when they introduce complexity.

### frontend-testing

Responsibilities:

- Component unit tests.
- Component behavior tests.
- Integration tests.
- End-to-end tests.
- Visual regression.
- Accessibility testing.
- Responsive layout testing.
- Error-state testing.
- Navigation and routing tests.
- API contract verification.
- Cross-browser or cross-device testing where applicable.

Use Microsoft Playwright and Anthropic Webapp Testing for web applications.

Provide adapters for native mobile and desktop testing.

Integrate with Superpowers TDD and verification methodologies.

## 4. Technology profiles

Implement framework-specific profiles loaded dynamically according to the detected project.

Initial priority:

P0:

- React.
- Next.js.
- .NET MAUI.

P1:

- Angular.
- Vue.
- WPF.

P2:

- Avalonia.
- React Native.
- Flutter.
- SwiftUI.
- Jetpack Compose.

Each profile must define:

- Framework detection rules.
- Supported versions.
- Recommended architecture patterns.
- Component conventions.
- Styling and theming.
- Design token translation.
- Routing and navigation.
- State management.
- Data fetching.
- Accessibility.
- Performance.
- Testing.
- Build and verification commands.
- Official documentation references.
- Known limitations.

Framework profiles must use progressive disclosure.

Only load guidance for the active technology and task.

Do not automatically upgrade frameworks or introduce new dependencies without justification.

## 5. Frontend engineering agents

Add four specialized agents:

### frontend-architect

Responsible for frontend architecture, application structure, component boundaries and framework decisions.

### frontend-developer

Responsible for production UI implementation, design-to-code, component development, API integration and state management.

### frontend-reviewer

Responsible for independent frontend code review, architecture compliance, design system compliance, performance, maintainability and security findings.

### frontend-qa

Responsible for frontend testing, interaction verification, accessibility testing, visual regression and release evidence.

These agents must integrate with the original UX agents.

The reviewer must be independent of the implementation agent.

Restrict skills and tools to the agent's assigned responsibilities where supported by the runtime.

## 6. Additional lifecycle hooks

Implement:

- SessionStart: frontend-stack-discovery.
- PreToolUse: approved-design-contract.
- PostToolUse: component-compliance.
- PostToolUse: frontend-test-trigger.
- SubagentStop: frontend-review-gate.
- TaskCompleted: frontend-acceptance-gate.
- Stop: frontend-completion-gate.
- PreToolUse: frontend-pr-gate.

Reuse existing hooks where possible instead of registering redundant handlers.

All hooks must respect the original UX Superpowers engineering requirements.

Use affected-file and feature-level scoping.

Do not require a new UX design cycle for every frontend bug fix or internal refactoring.

For implementation changes that affect an approved user experience, invalidate the affected design approvals and request targeted review.

Allow emergency fixes through an explicit, logged and configurable exception policy.

## 7. Frontend implementation gates

Extend the workflow with:

- F0: Frontend architecture accepted.
- F1: API and component contracts available.
- F2: Production implementation completed.
- F3: Automated engineering tests passed.
- F4: Independent frontend review passed.
- F5: Implementation verified against approved UX design.
- F6: Release evidence complete.

Integrate these with existing UX gates and Superpowers checkpoints.

Do not duplicate equivalent approvals or testing requirements.

Each gate must be supported by evidence, not merely an agent's statement that work is complete.

## 8. Design-to-production traceability

Extend traceability to include:

Product requirement → User story → UX flow → Screen → Design component → Production component → API contract → Implementation task → Automated test → Verification evidence.

Maintain machine-readable relationships between these artifacts.

A modified requirement or design must identify affected implementation components and tests.

Where a production component deviates from the approved design, generate a finding or design-change request.

Do not silently change the design source of truth to match an incorrect implementation.

## 9. Frontend Definition of Done

A frontend task is complete only when applicable requirements are satisfied:

- Approved UX requirements are implemented.
- Design tokens and components are respected.
- Required interaction states are implemented.
- Responsive behavior is verified.
- API contracts are respected.
- Accessibility checks are completed.
- Unit and component tests pass.
- Integration tests pass.
- End-to-end user flows pass.
- Visual differences are reviewed.
- Performance budgets are satisfied.
- No unresolved critical findings remain.
- Independent review is completed.
- Required evidence is stored.

Allow project-specific criteria, justified waivers and human-approved exceptions.

## 10. Additional evaluation projects

Build representative evaluations covering:

- React SaaS dashboard.
- Next.js customer portal.
- .NET MAUI mobile application.
- WPF enterprise desktop application.
- Existing application receiving a new feature.
- API-driven forms and data-heavy tables.
- Responsive and RTL interfaces.
- Design-to-code translation using Claude Design artifacts.
- Existing design system compliance.
- Visual regression and accessibility failure detection.

Test framework detection, skill routing, hooks, gate enforcement, component reuse, API integration, design fidelity and compatibility with Product Superpowers and Superpowers.

Track actual evaluation results and unsupported capabilities.

## 11. Final objective

Deliver a production-grade, extensible, independently installable UX Superpowers plugin capable of managing:

- UX discovery.
- Experience architecture.
- Interaction design.
- UI and design systems.
- Claude Design prototyping.
- Production frontend architecture and implementation.
- API integration.
- State management.
- Testing.
- Design verification.
- Independent review.
- Release readiness.

The plugin must support human-assisted development and autonomous AI software factories.

Update the original architecture, skill-selection matrix, workflow specifications, repository structure, implementation roadmap and evaluation plan to incorporate these requirements before beginning implementation.
