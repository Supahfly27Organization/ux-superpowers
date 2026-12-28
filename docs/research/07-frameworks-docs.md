# 07 Framework documentation facts (P0: React, Next.js, .NET MAUI; cross-cutting: detection, tokens, Web Vitals)

Checked 2026-12-28. Scope was narrowed mid-task: Angular, Vue, WPF, Avalonia, React Native, Flutter, SwiftUI and
Compose belong to another worker. Section 8 holds only what was already collected for them.

Labels: [reg] = package registry JSON; [doc] = official docs or official repo; [adv] = GitHub security advisory of the
owning repo; [judgment] = my recommendation; [unverified] = not confirmed from an official source in this run.
Docs were mostly read as raw Markdown from the official docs repositories (Next.js at tag v16.5.3, others at main).

## 1. Versions and support

| Item | Stable | Supported lines | Source |
|---|---|---|---|
| React | 19.3.1 (2026-10-14); 19.3.0 on 2026-09-09 | No published end dates. Security fixes are backported to all affected majors. Oct 2026 fixes: 19.0.9, 19.1.10, 19.2.9, 19.3.1. Last 18.x is 18.3.1 (2024-04-26) | [reg] registry.npmjs.org/react; [doc] react.dev/versions, react.dev/community/versioning-policy |
| Next.js | 16.5.3 (2026-12-17) | 16.x Active LTS, no end date given. 15.x Maintenance LTS until 2027-01-31 (extended from 2026-10-21), latest 15.5.31. 14 and older unsupported | [reg]; [doc] nextjs.org/support-policy |
| .NET MAUI | 11.0.20 (2026-12-07) | MAUI 11 until 2028-05-09. MAUI 10 (10.0.130) until 2027-05-11. MAUI 9 ended 2026-05-12 | [doc] dotnet.microsoft.com/en-us/platform/support/policy/maui; [reg] nuget Microsoft.Maui.Controls |
| .NET | 11.0.1 STS and 10.0.16 LTS (both 2026-12-08) | Both until 2028-11-14. 8 and 9 ended 2026-11-10 | [doc] dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core; endoflife.date |

- MAUI support is shorter than .NET support: .NET 10 LTS runs to 2028-11 but MAUI 10 stops 2027-05-11 (6 months after
  the next major). A profile must check the MAUI policy, not the .NET one.
- endoflife.date lists Next 16 active support as ended 2026-10-22; the official page says Active LTS. Use the official
  page. endoflife.date has no MAUI, Flutter or Avalonia entry under the slugs tried (maui, dotnet-maui, flutter, avalonia).
- Node minimums [reg]: Next 16.5.3 >=20.9.0; Vitest 5.1.2 ^22.12 || ^24 || >=26; ESLint 10.17 ^20.19 || ^22.13 || >=24;
  react-router 8.5.5 >=22.22; Vite 8.4.6 ^20.19 || >=22.12; @axe-core/playwright 4.14.1 >=22.12. Next alone runs on Node
  20, but the usual test stack needs 22 or 24. Next's own Vitest guide says to use Node 24.15+.

Tool versions [reg]: typescript 7.1.2; vite 8.4.6; vitest 5.1.2; @playwright/test 1.66.1; axe-core 4.14.1;
@axe-core/playwright 4.14.1; @testing-library/react 16.3.3; @testing-library/dom 10.4.2; msw 3.0.13; jest 30.5.2;
@tanstack/react-query 5.109.0; react-router 8.5.5 (7.x line still patched: react-router-dom latest is 7.18.8);
tailwindcss 4.3.5; eslint 10.17.0; eslint-plugin-react-hooks 7.1.1; eslint-plugin-jsx-a11y 6.10.2 (last release
2024-10-26); eslint-config-next 16.5.3; babel-plugin-react-compiler 1.0.0; storybook 11.1.2; web-vitals 6.2.3;
lighthouse 13.9.1; @lhci/cli 0.18.0; style-dictionary 5.8.1; appium 4.1.0; jest-axe 11.0.0; vitest-axe 0.1.0
(2022, treat as unmaintained). react-scripts (CRA) 5.0.1, last published 2022-04.

## 2. Detection and precedence (all 11 profiles)

Evaluate per project directory (each package.json, *.csproj, pubspec.yaml, Gradle module), never once per repository.
Output a list of {root, profile, evidence, version, confidence}.

### 2a. JavaScript: first match wins
1. **Next.js**: `next` in dependencies or devDependencies. Raise confidence with `next.config.{js,mjs,ts,mts}`, a script
   that runs `next`, or an `app/`, `src/app/`, `pages/`, `src/pages/` directory. `next` only in peerDependencies = a
   library for Next, not an app. Vercel's own detector uses just the `next` package.
2. **React Native**: `react-native` or `expo` in dependencies. Must come before React.
   - The official Expo template depends on react, **react-dom** and **react-native-web** as well as react-native, so
     react-dom does not prove a web app. Record `expo: true` as a variant. Expo also has a web target: load web
     testing only when `react-native-web` and a web script exist.
   - The bare RN template has react + react-native and no react-dom.
   - A web project with `react-native-web` but no `react-native` or `expo` stays React [judgment].
3. **Angular**: `@angular/core` (Vercel's detector uses `@angular/cli`); `angular.json` confirms. `angular` (1.x) is
   AngularJS and must not match.
4. **Vue**: `vue`. Nuxt depends on vue: `nuxt` gives profile vue, variant nuxt. Vue 2 = unsupported variant.
5. **React**: `react` in dependencies and none of the above. Variants: react-router framework mode
   (`@react-router/dev` or `react-router.config.*`), vite, CRA (`react-scripts`), gatsby, astro, tanstack-start, remix.
   `react` only in peerDependencies = component library: React profile, `library: true`, no app build or E2E.
- Both `vue` and `react` direct in one package (Storybook, Astro islands, docs sites): report both, ask or use the file
  extension of the edited file [judgment].
- Preact aliasing (`"react": "npm:@preact/compat"`) matches `react` falsely: check for the `npm:` prefix [judgment].

### 2b. .NET: read csproj plus inherited Directory.Build.props and Directory.Packages.props
1. **MAUI**: `<UseMaui>true</UseMaui>` (template also sets SingleProject and TargetFrameworks with -android, -ios,
   -maccatalyst, -windows10.0.19041.0) or PackageReference `Microsoft.Maui.Controls`.
   - The MAUI 11 template has an **option for Avalonia handlers** (`AvaloniaControlsMauiGenerateBootstrap`, extra plain
     TFM). `Avalonia.Controls.Maui` is still 11.0.0-rc.3 on NuGet. So MAUI must win over Avalonia, with variant
     `avaloniaHandlers`.
   - `BlazorWebView` use or Sdk `Microsoft.NET.Sdk.Razor` with UseMaui = Blazor Hybrid variant: UI is HTML in a WebView.
2. **Avalonia**: PackageReference `Avalonia` or `Avalonia.Desktop`, no UseMaui. Files `.axaml`; plain `net*` TFM,
   OutputType WinExe. `.axaml` alone is supporting evidence only.
3. **WPF**: `<UseWPF>true</UseWPF>` with a `-windows` TFM [doc]. If an Avalonia package is also there (interop or
   migration), report both [judgment]. Legacy .NET Framework: non-SDK csproj referencing PresentationFramework.
   `UseWindowsForms` alone, or WinUI 3 (`UseWinUI`), is not WPF.
- `.xaml` files alone cannot tell WPF, MAUI, WinUI and UWP apart. Fallback by root xmlns: MAUI
  `http://schemas.microsoft.com/dotnet/2021/maui`; WPF `.../winfx/2006/xaml/presentation` (UWP and WinUI share it)
  [unverified in this run]. MAUI 11 makes xmlns declarations optional, so this fallback can find nothing in new files.
- Test projects referencing the app match by ProjectReference, not by property: classify them as tests.
- If the SDK is present, `dotnet msbuild <proj> -getProperty:UseMaui,UseWPF,TargetFrameworks` evaluates imports
  correctly; text parsing does not. [unverified in this run; and it evaluates project code, so run it only in trusted
  repos]

### 2c. Others
- **Flutter**: `pubspec.yaml` with `dependencies: flutter: sdk: flutter` [doc: official template]. A pubspec without it is
  plain Dart. Its `android/` and `ios/` folders contain Gradle and Xcode projects: stop descending once Flutter matches.
- **Jetpack Compose**: plugin id `org.jetbrains.kotlin.plugin.compose` (often through `libs.versions.toml`) or
  `buildFeatures { compose = true }` [doc]. Plugin `org.jetbrains.compose` = Compose Multiplatform, a separate variant.
  The same plugin id is applied there too, so check for it first.
- **SwiftUI**: no manifest flag. `*.xcodeproj` or `Package.swift` plus `import SwiftUI` in Swift files; `import UIKit`
  only = not this profile [judgment].
- React Native, Flutter and MAUI own nested native folders: prune `android/`, `ios/`, `macos/`, `windows/`, `Platforms/`,
  `node_modules/`, `Pods/`, `bin/`, `obj/`, `build/`, `.next/`.

### 2d. Monorepos and version resolution
- Workspace signals: `workspaces` in package.json, `pnpm-workspace.yaml`, `turbo.json`, `nx.json`, `.sln/.slnx`.
- Root package.json often holds only devDependencies: do not assign the root a framework from tooling.
- The version string may be `workspace:*`, `catalog:` or a range. Resolve from the lockfile or
  `node_modules/<pkg>/package.json`; otherwise report the range with `resolved: false`. Security checks need the
  resolved version.
- Order between families: Flutter > React Native > Compose/SwiftUI for nested directories; MAUI > Avalonia > WPF; Next >
  React Native > Angular > Vue > React inside one package.json. (`next` with `react-native` in one package happens in
  universal apps: report both [judgment].)

Sources: official templates in expo/expo `templates/expo-template-default`, react-native-community/template,
vitejs/vite `create-vite/template-react-ts`, vuejs/create-vue, AvaloniaUI/avalonia-dotnet-templates, dotnet/maui
`src/Templates` at tag 11.0.20, flutter/flutter `templates/app`; vercel/vercel `packages/frameworks/src/frameworks.ts`;
learn.microsoft.com/dotnet/core/project-sdk/msbuild-props-desktop;
developer.android.com/develop/ui/compose/setup-compose-dependencies-and-compiler.

## 3. React

**Architecture** [doc react.dev/learn/creating-a-react-app]: new apps should start with a framework: Next.js App Router,
React Router (page still says v7, npm is at 8.5.5), Expo for native. From scratch: Vite, Parcel or Rsbuild. CRA is
deprecated since Feb 2025 [unverified here; last publish 2022].
**Routing**: React Router or TanStack Router. **Data** for REST: TanStack Query, SWR or RTK Query; prefetch in router
loaders or on the server to avoid waterfalls. **State**: local state, lift up, context; effects are not for derived state
("You Might Not Need an Effect"). React names no single global state library.
**Styling and tokens**: no React preference. Tokens as CSS custom properties consumed by CSS Modules, Tailwind `@theme`
or inline `var()`.
**Compiler**: React Compiler 1.0 stable (Oct 2025), opt-in, memoises components and hooks automatically. Lint rules ship
in eslint-plugin-react-hooks 7 `recommended`: includes purity, refs, set-state-in-effect, immutability. Components that
break the rules are skipped, not broken. With the compiler on, do not add new useMemo/useCallback by default.
**New in 19.3** [doc react.dev/blog/2026/09/09/react-19-3]: `<ViewTransition>` and `addTransitionType` stable (DOM only);
Fragment refs; `use(browser())` from react-dom to opt a component out of SSR; Trusted Types passed through without
string coercion; `<Context>` rendered directly from Server Components; independent Transitions.
**Breaking points agents miss** [doc React 19 upgrade guide]: `ReactDOM.render`, `hydrate`, `findDOMNode`,
`unmountComponentAtNode`, string refs, legacy context, function `propTypes`/`defaultProps`, `react-dom/test-utils` (use
`act` from react) and UMD builds are gone; `ref` is a normal prop (forwardRef unnecessary); `react-test-renderer`
deprecated in favour of Testing Library; new JSX transform required.
**React Router 8**: needs Node 22.22+, React 19.2.7+, Vite 7+ in framework mode; middleware is standard. Do not upgrade
7 to 8 without a request: 7.x is still patched.
**Testing**: Testing Library principle is testing DOM as the user sees it. Vitest or Jest for components, Playwright E2E.
**Lint**: the official Vite React template now ships **oxlint**, not ESLint. Detect the linter from scripts and config;
do not assume ESLint.
**Verification commands** (any OS): the package's own scripts first; otherwise `npx tsc -b` (or `--noEmit`),
`npx eslint .` or `npx oxlint`, `npx vitest run`, `npm run build`, `npx playwright test`. Vitest watches by default: use
`vitest run` in scripts.

## 4. Next.js

**Bundled, version-matched docs** [doc guides/ai-agents]: since 16.2 the docs ship in `node_modules/next/dist/docs/`
(with `llms.txt` in versions that include it). Since 16.5 `next dev` writes a managed block to the root `AGENTS.md`
(turn off with `agentRules: false`). Next reports its evals favour the bundled docs over skills (100% versus up to 79%).
**Implication: our Next profile should be thin, tell the agent to read the bundled docs, and not overwrite the managed
AGENTS.md block.** Running `next dev` can therefore modify a file in the user's repo.
Every nextjs.org/docs page has a `.md` version. The dev server exposes MCP at `/_next/mcp` (`next-devtools-mcp`).

**Architecture**: Server Components by default; put `'use client'` at the leaves; Client Components still render on the
server. **Data**: fetch in Server Components; do not call Route Handlers from Server Components; a client library (SWR,
TanStack Query) only when a shared browser cache is needed. **Mutations**: Server Actions. **Routing**: App Router files.
**State**: URL, server state, then local client state.
**Caching, two models**: `cacheComponents: true` (default in new create-next-app projects) uses `use cache` + `cacheLife` +
`<Suspense>`; existing apps may use the previous model. Detect the flag before advising. Set `partialPrefetching`
explicitly when cacheComponents is on. Both become always-on in the next major.
**Styling**: Tailwind (Turbopack loader `@tailwindcss/turbopack`; webpack needs `@tailwindcss/postcss`), CSS Modules,
global CSS. Fonts through `next/font`, images through `next/image`.
**Accessibility**: built-in route announcer reads document.title, then h1, then path: every page needs a unique title.
`eslint-config-next` includes some jsx-a11y rules.
**Testing**: Vitest or Jest + Testing Library for synchronous components; **async Server Components are not supported by
Vitest, use E2E (Playwright)**.

**16.x breaking changes agents get wrong** [doc upgrading/version-16]:
- `cookies()`, `headers()`, `draftMode()`, `params`, `searchParams` are async only.
- `middleware.ts` deprecated in favour of `proxy.ts` (Node runtime only; keep middleware for edge).
- `next lint` removed, and `next build` **no longer lints**: a build gate alone does not lint.
- Turbopack is default; a custom webpack config makes `next build` fail unless `--webpack` or migration.
- `revalidateTag(tag)` needs a second argument; `updateTag` for read-your-writes in Server Actions.
- Parallel route slots need `default.js` or the build fails. PPR flag replaced by cacheComponents. AMP and runtime config
  removed. `images.domains` deprecated.
- eslint-config-next 16 turns on react-hooks 7 rules, so untouched code can fail lint.
- TypeScript 7 has no JS compiler API: Next uses the `tsc` CLI, without Next-specific error frames.
- Browsers: Chrome, Edge, Firefox 111+, Safari 16.4+.

**Commands** (any OS): `npx next typegen` then `npx tsc --noEmit`; `npx eslint .`; `npx next build`; `npx vitest run`;
`npx playwright test` against `next build && next start`.

## 5. Web security (React and Next)

Minimum safe versions on 2026-12-28 [adv]:
| Package | Minimum | Why |
|---|---|---|
| react-server-dom-{webpack,parcel,turbopack} | 19.0.9 / 19.1.10 / 19.2.9 / 19.3.1 | CVE-2026-126187 critical RCE, CVE-2026-130165 DoS (2026-10-14). Earlier: CVE-2025-55182 critical RCE (2025-12-03) |
| next 16 | **16.5.2** | December 2026 release: 5 high (credential disclosure through Server Action redirects CVE-2026-154798, unsafe distDir CVE-2026-154808, three DoS), 3 medium |
| next 15 | **15.5.31** | same release; line ends 2027-01-31 |
| next 14 and older | none | unsupported; affected by several later critical issues |
| react-router 8 / 7 | 8.5.1 / 7.18.6 | November 2026: prototype pollution, DoS, CSRF bypass, open redirect. DoS CVE-2026-139998 covers >=6.0.0 with only 7.18.3 and 8.3.1 listed as fixes, so v6 has no listed fix |
| vite | 8.3.7, 8.2.5, 8.1.7, 7.3.8, 6.4.6 (8.4 stable not listed as affected) | CVE-2026-140097 critical RCE (2026-11-10); build machine and dev server risk |

- Client-only React apps are not affected by the RSC issues (stated in the advisory). `react` itself is not the vulnerable
  package: check react-server-dom-* or the framework version. Next's `react` peer range (^18.2 || ^19) says nothing about
  safety because the App Router uses a built-in React canary.
- Next critical history in 2026: image optimisation RCE (2026-08-25, 2026-10-14), next/og RCE (CVE-2026-94545), `use cache`
  RCE (2026-10-14), Windows-hosted RCE (CVE-2026-75604). Minimums move about monthly: the plugin should query
  advisories (`npm audit`, GitHub advisory API) and hold these numbers only as a dated floor.
- **Proxy/middleware is not an authorization boundary.** From the December 2026 release Next no longer treats proxy bypasses
  as vulnerabilities. Check auth in Server Components, Server Actions, Route Handlers or a Data Access Layer.
- Server Actions are public POST endpoints: authenticate, authorise and validate input inside each one; return minimal
  DTOs; mark server modules with `import 'server-only'`.
- Only `NEXT_PUBLIC_*` reaches the browser, inlined at build time.
- Sessions: HttpOnly, Secure, SameSite cookies set by the server. The Next guide never suggests localStorage for tokens.
- CSP: nonces force dynamic rendering on every page and are incompatible with PPR. `unsafe-eval` only in development.
  React 19.3 supports `require-trusted-types-for 'script'`.
Sources: github.com/vercel/next.js/security/advisories, github.com/facebook/react/security/advisories,
github.com/remix-run/react-router/security/advisories, github.com/vitejs/vite/security/advisories,
nextjs.org/blog/december-2026-security-release, nextjs.org/docs/app/guides/{data-security,authentication,content-security-policy}.

## 6. Core Web Vitals

| Metric | Good | Needs improvement | Poor |
|---|---|---|---|
| LCP | <= 2.5 s | to 4.0 s | > 4.0 s |
| INP | <= 200 ms | to 500 ms | > 500 ms |
| CLS | <= 0.1 | to 0.25 | > 0.25 |

- 75th percentile of field page loads, mobile and desktop separately; all three must pass. web.dev/articles/vitals,
  web.dev/articles/defining-core-web-vitals-thresholds.
- INP cannot be measured by Lighthouse; Total Blocking Time is the lab proxy. A CI report must say "lab" and must not claim
  that Core Web Vitals pass.
- web-vitals 6 (2026-07-21) supports soft navigations (`reportSoftNavs: true`; Chrome 151+), which matters for SPAs:
  classic metrics count only full page loads. No new Core Web Vital found on the official pages.

## 7. Design tokens (DTCG)

- Stable version **2025.10**, Final Community Group Report dated 28 October 2025, three modules: Format, Color, Resolver.
  "Considered stable" and "intended for implementation". It is **not a W3C Standard nor on the Standards Track**: do not
  call it a W3C standard. A newer editor's draft exists (dated 2026-12-28) and says not to implement it.
- Files `.tokens` or `.tokens.json`, media type `application/design-tokens+json`. Schema:
  `https://www.designtokens.org/schemas/2025.10/format.json`.
- Every token needs `$value` and a resolvable `$type`; without a type the token is invalid and tools must not guess.
- Changes from older drafts that agents get wrong: color `$value` is an object `{colorSpace, components, alpha?, hex?}`, not a
  hex string; dimension is `{value, unit}` with unit only `px` or `rem`; duration is `{value, unit}` (`ms` or `s`). Groups
  support `$extends`, `$root`, `$deprecated`. Aliases use `{group.token}`.
- Types: color, dimension, fontFamily, fontWeight, duration, cubicBezier, number; composite: strokeStyle, border,
  transition, shadow, gradient, typography. No string, boolean or percentage type.
- Themes: use the **Resolver** module (`version: "2025.10"`, `sets`, `modifiers` with contexts such as light and dark,
  `resolutionOrder`), not vendor `$extensions`.
- Platform mapping stated in the spec: px = Android dp = iOS pt; 1rem = 16sp on Android; platforms without rem need a lossy
  conversion at an assumed 16px.
- Tool: Style Dictionary 5.8.1 (Node >= 22). Its changelog adds 2025.10 dimension (5.4.0), duration and `$root` (5.7.x)
  support. Resolver support and a built-in MAUI/WPF/Avalonia output were not confirmed: plan a custom formatter
  [unverified].

Translation targets [doc for the platform mechanism, judgment for the mapping]:
| Target | Tokens become | Theme switch |
|---|---|---|
| Web | CSS custom properties on `:root`, overrides by `[data-theme]` or `prefers-color-scheme`; Tailwind 4 `@theme` | attribute or media query |
| MAUI | ResourceDictionary (Colors.xaml, Styles.xaml): Color, x:Double, Thickness | `AppThemeBinding Light=.. Dark=..` for system light/dark; `DynamicResource` plus swapped dictionaries for runtime or more than two themes. `StaticResource` never updates |
| WPF | ResourceDictionary of brushes and doubles | `DynamicResource` with merged dictionary swap; Fluent `ThemeMode` (.NET 9+) |

MAUI has no alpha-last hex: MAUI and WPF use #AARRGGBB while CSS uses #RRGGBBAA. Convert explicitly [unverified here].
Sources: designtokens.org/TR/2025.10/{format,color,resolver}/, github.com/design-tokens/community-group.

## 8. .NET MAUI

**Requirements by version** [doc supported-platforms]: MAUI 11: Android 7.0 (API 24), iOS 15, macOS 14 (Mac Catalyst 17),
Windows 10 1809 (17763). MAUI 10: API 21, iOS 12.2, macOS 12. December 2026 .NET for iOS builds need **Xcode 27.3 on macOS
26.6+** (dotnet/macios releases). Install with `dotnet workload install maui`.

**Architecture**: MVVM (CommunityToolkit.Mvvm 8.4.2), constructor injection through `MauiProgram`, Shell with
`Routing.RegisterRoute` and `GoToAsync`. Data over HttpClient from injected services. Shell pages are created on demand,
which helps startup.
**Components**: CollectionView for lists (virtualised); ListView, TableView and the Cell types are deprecated.
**Styling**: XAML ResourceDictionary, implicit and keyed styles, Visual State Manager; see tokens table.

**MAUI 11 changes agents get wrong** [doc whats-new/dotnet-11, dotnet-10]:
- CoreCLR replaces Mono on Android, iOS, Mac Catalyst. `UseMonoRuntime=true` fails with NETSDK1242. Remove
  `UseInterpreter`, `MtouchInterpreter`, `RunAOTCompilation`, `EnableLLVM`, `AndroidEnableProfiledAot`.
- `Microsoft.Maui.Controls.Compatibility` no longer ships.
- xmlns declarations are implicit. Shell route templates with path parameters are new. Windows CollectionView2 handler,
  Android handler-based Shell and iOS NavigationPage/TabbedPage/FlyoutPage handlers are defaults: custom renderers may
  need explicit registration.
- From MAUI 10: `FadeTo` etc. become `FadeToAsync`; `DisplayAlert` becomes `DisplayAlertAsync`; `MessagingCenter` is
  internal (use WeakReferenceMessenger); `Page.IsBusy` obsolete; `Accelerator` and `ClickGestureRecognizer` removed;
  use `SafeAreaEdges`.
- XAML source generation: `<MauiXamlInflator>SourceGen</MauiXamlInflator>`, recommended but documented as not yet default.

**Performance** [doc deployment/performance, trimming, nativeaot]:
- No official numeric startup threshold was found: set a budget per device and measure a regression against a baseline.
- Compiled bindings (`x:DataType`) resolve 8 to 20 times faster and are mandatory with full trimming or NativeAOT. Make
  XC0022, XC0023, XC0024 and XC0025 errors through `WarningsAsErrors`; set
  `MauiEnableXamlCBindingWithSourceCompilation` for bindings with Source.
- Release uses partial trimming. `TrimMode=full` breaks string bindings, `LoadFromXaml`, `[QueryProperty]` (use
  IQueryAttributable), `OnPlatform`/`OnIdiom` markup extensions and implicit conversions. Do not condition TrimMode or
  PublishAot by configuration, and do not set TrimMode with NativeAOT.
- NativeAOT: iOS and Mac Catalyst opt-in, Android experimental. Any trim or AOT warning = not compatible. Verify with
  `dotnet publish`; `dotnet build -t:Publish` is not equivalent.
- Tools: `dotnet-trace`, PerfView on Windows, `maui profile startup` (experimental; Android and iOS simulator only).
  Measure on the lowest-spec real device.

**Accessibility** [doc fundamentals/accessibility]: SemanticProperties (Description, Hint, HeadingLevel) are recommended;
AutomationProperties are superseded except for tree exclusion. Traps: Description on a Label silences its text;
Description on Entry/Editor breaks TalkBack actions; Description on an iOS container hides its children; Hint conflicts
with Entry.Placeholder on Android; heading levels collapse to one on Android and iOS. Do not hardcode sizes; support large
fonts and high contrast. The docs state no tool emulates the screen reader and manual device testing remains needed.

**Security**: `SecureStorage` for tokens (Keychain, Android encrypted prefs): handle exceptions and exclude it from Android
Auto Backup. Preferences are not secret storage. Never ship a client secret; the docs recommend a web backend for OAuth
and strongly advise against mobile-only flows. Passkeys API is new in 11. HybridWebView and BlazorWebView: load local
content only [judgment]. No advisories are published in dotnet/maui itself; risk comes from the runtime, so keep the
SDK at **11.0.1 / 10.0.16** or later (December 2026 has critical and high runtime CVEs).

**Testing and commands**
| Check | Command | Needs |
|---|---|---|
| Restore, compile Android | `dotnet build -f net11.0-android -c Release` | Android SDK, JDK; any OS |
| Compile Windows | `dotnet build -f net11.0-windows10.0.19041.0` | Windows |
| Compile iOS / Mac Catalyst | `dotnet build -f net11.0-ios` / `-maccatalyst` | macOS + Xcode |
| ViewModel and service tests | `dotnet test` on an xUnit project targeting plain net11.0 | any OS |
| Format, analysers | `dotnet format --verify-no-changes` | any OS [unverified here] |
| Platform tests | `dotnet new androidtest / iostest / maccatalysttest`, `dotnet test --project` | emulator, simulator or device; Apple needs macOS |
| Control tests | `dotnet new mauitest` (Microsoft.Maui.Testing, **experimental**), `dotnet test -f net11.0-android` | Android, iOS, Mac Catalyst; **not Windows** |
| UI tests | Appium with NUnit | see below |
| Release proof | `dotnet publish -f <tfm> -c Release` on the project, never the solution | per platform |

For host tests the app or library must also target plain `net11.0`, with OutputType Exe conditioned off for it. Prefer
moving ViewModels to a class library [judgment].
- **maui CLI / DevFlow** (dotnet/maui-labs, 0.1.0-preview.19): visual tree, screenshots, taps and an MCP server for agents.
  Experimental; Mac Catalyst, iOS simulator and Linux supported, Android and Windows "in progress". It needs a NuGet
  package and an in-app HTTP agent: DEBUG only. Offer as optional; never add silently.

## 9. Native verification limits (needed for MAUI, applies to other native profiles)

What web tools cannot do:
- **axe-core** analyses a browser DOM. It cannot see MAUI, WPF, Avalonia, RN, Flutter, SwiftUI or Compose controls.
- **Playwright** drives browser engines. Exceptions: WebView2 over CDP (documented, Windows), Chrome for Android and
  Android WebView (**experimental**, ADB), Electron (**experimental**). So for MAUI it can only reach BlazorWebView or
  HybridWebView content, not native controls. iOS WKWebView is not documented as supported.
- Even on the web, axe finds "on average 57% of WCAG issues" by its own README; `color-contrast` does not work in jsdom; and
  Playwright removed `page.accessibility` in 1.57 (use @axe-core/playwright and aria snapshots).

Real tools and status:
| Tool | Covers | Status 2026-12-28 | Automated in CI? |
|---|---|---|---|
| Axe.Windows (NuGet) | Windows UIA rules on a running process | 2.4.2 from 2024-11-01. Repo alive (last commit 2026-11-05) but only dependency and build commits: slow maintenance | Yes, on an interactive Windows session [judgment] |
| Accessibility Insights for Windows | Live Inspect, FastPass (60+ automated checks + manual tab stops) | latest stable v1.1.2924.01, 2025-01-03; prereleases to 2025-10; recommended by Microsoft Learn (page updated 2026-12-03) | No, a desktop GUI. Use Axe.Windows |
| Accessibility Insights for Android | n/a | **Retired**, repo archived 2023-06-26. MAUI docs still link it | No |
| Appium 4.1.0 | all MAUI targets | Active | Yes |
| Appium XCUITest driver 13.16.1 | iOS; `mobile: performAccessibilityAudit` wraps the XCTest audit (Xcode 15+, iOS 17+) | Active | Yes, macOS |
| Appium UIAutomator2 10.13.0, Mac2 5.7.1 | Android; Mac Catalyst | Active | Yes; emulator, macOS |
| appium-windows-driver / WinAppDriver | Windows | **Archived and deprecated; not compatible with Appium 4.** WinAppDriver last stable 2020-11 | Do not use for new work |
| **appium-wincore-driver** 6.2.5 | UWP, WinForms, WPF, Win32, WebView2 through CDP | Official replacement, very active, but young (created 2026-03) and few users | Yes, Windows |
| FlaUI 5.0.0 | Windows UIA from .NET | Release 2025-02-25; repo pushed 2026-08 | Yes, Windows |
| Android Accessibility Scanner, Play pre-launch report | labels, touch targets, contrast | Current docs. Underlying Google test framework repo last pushed 2024-04 | Manual / after upload |
| axe-android (Deque, open source) | Android Views | **Archived**, last push 2023-08 | No |

- **Conflict in official docs**: the MAUI UI-testing page (2026-04-14) still tells users to install appium-windows-driver and
  WinAppDriver 1.2.1. The Appium project says that driver is deprecated and does not work with Appium 4. Our MAUI profile
  must use WinCore (or FlaUI) on Windows, or pin Appium 3.
- On Windows only, the MAUI docs locate AutomationId with `MobileBy.AccessibilityId`; elsewhere `MobileBy.Id`. MAUI 11
  hides anonymous layout containers from UIA: give them AutomationId for tests.
- On this Windows machine a run can prove: compile for Android and Windows, host unit tests, Android emulator tests, Windows
  UI automation and Axe.Windows. It **cannot** prove anything on iOS or Mac Catalyst: report those as "not verified", never
  as passed.
- No automated tool proves screen reader quality, focus order meaning or gesture alternatives. The gate must need a
  human check with TalkBack, VoiceOver and Narrator, or record it as open.
Sources: learn.microsoft.com/dotnet/maui/deployment/ui-testing, /fundamentals/accessibility;
learn.microsoft.com/windows/apps/design/accessibility/accessibility-testing; READMEs of the appium, axe-windows, FlaUI and
accessibility-insights repos; playwright.dev/docs/{webview2,accessibility-testing};
developer.android.com/guide/topics/ui/accessibility/testing.

## 10. Leftovers for the dropped frameworks (short, for the other worker to confirm)

- Angular 22.3.4; 21 LTS to 2027-06-30; 20 ended 2026-11-28 (endoflife.date). Security floor 22.3.4 / 21.2.28 with SSR
  (platform-server XSS, 2026-12-18); 20 stays unpatched for it. zone.js 0.16.4.
- Vue 3.5.48, Vue Router 5.7.7, Pinia 4.1.1, Nuxt 4.7.1 (Nuxt 3 ended 2026-07-31). Vue SSR floor 3.5.46.
- WPF: ships with .NET, so 11.0.1 / 10.0.16. WindowsDesktop RCE fixes came in 10.0.13 and 11.0.0-rc.2 (2026-10-13). Fluent
  ThemeMode in code is still experimental (WPF0001).
- Avalonia 12.2.2 (11.3.24 also patched); floor 12.2.2 for Avalonia.Browser. Templates now use Avalonia.Themes.Fluent2.
- React Native 0.89.1 (0.88 and 0.89 active), Expo SDK 58 (59 on `next`). Flutter 3.50.4 / Dart 3.14.4; the app template now
  depends on `material_ui`. Compose BOM 2026.12.00, Kotlin 2.5.0; `ui-test-junit4-accessibility` exists.
- SwiftUI: nothing collected.

## 11. Not verified
- CRA deprecation notice, legacy WPF and XAML xmlns values, `dotnet msbuild -getProperty`, `dotnet format`, #AARRGGBB order.
- Style Dictionary Resolver support and XAML outputs.
- Whether Axe.Windows works in a headless Windows CI session. WinCore with MAUI: MAUI on Windows is WinUI 3, and the driver README names UWP, WinForms, WPF and Win32 but not WinUI 3. No test was run.
- No command in this file was executed against a real project.
