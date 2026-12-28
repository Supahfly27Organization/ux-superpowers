# Framework profiles P1 and P2: verified facts

Checked 2026-12-28. Sources are registries (npm, NuGet, pub.dev, Google Maven, Flutter release JSON, .NET release JSON),
official docs or their source repos, and the GitHub Advisory Database.
Tags: [V] = read in an official source today. [J] = my judgment or proposed rule. [U] = unverified.
Nothing was built, installed or executed; every command below comes from docs or templates, not from a run.

## 0. Cross-cutting findings

1. TypeScript `latest` is 7.1.2, but Angular 22 requires `>=6.0 <6.1` and Angular 21 `>=5.9 <6.0` [V]. create-vue still
   pins `typescript ~6.0.0` with `vue-tsc ^3.4.5` [V]. Never run `npm i typescript@latest` in these projects.
   `vue-tsc` has an open peer range (`>=5.0.0`), so npm will not warn [V]. Vue's TS 7 path is the separate
   `@vue/content-mapper`, npm `latest` = 4.0.0-alpha.0 [V].
2. Playwright drives browsers. Native reach is limited to: experimental Android support covering Chrome for Android and
   WebView, experimental Electron, and WebView2 over CDP [V]. Device emulation is browser emulation
   (user agent, viewport, touch), not a native app [V]. It cannot inspect a WPF, Avalonia desktop, React Native, Flutter native,
   SwiftUI or Compose tree [J, follows from the documented scope].
3. axe-core works on a DOM. Its README claims on average 57% of WCAG issues found automatically; other results come back "incomplete"
   and need manual review. `color-contrast` does not work in JSDOM [V], so contrast needs a real browser.
   axe-core cannot scan native UI [J, from its documented browser scope]. `Axe.Windows` and Deque's "axe DevTools Mobile" are different products.
4. axe DevTools Mobile (commercial): seen only through search summaries of deque.com, page text not read [U]. Summaries say
   automation covers native iOS, native Android and React Native, with Flutter/.NET MAUI reached through the Appium plugin.
5. `appium-windows-driver` is deprecated and incompatible with Appium 4; it wraps WinAppDriver, whose last stable release is
   1.2.1 (2020-11-05). Official replacement: `appium-wincore-driver` 6.2.5 (2026-12-22), Microsoft UI Automation based, supports
   WPF, no WinAppDriver needed. 4.x+ needs Appium 4, 3.x supports Appium 3 [V]. Avalonia docs still say to install WinAppDriver [V].
6. .NET 8 and .NET 9 both reached end of support on 2026-11-10. Only .NET 10 and .NET 11 are supported, both to 2028-11-14 [V].
7. Advisory minimums below are the highest `first_patched_version` in the GitHub Advisory Database per major on the check date.
   They go stale: the plugin should run `npm audit`, `dotnet list package --vulnerable`, etc. rather than hardcode them [J].
8. Style Dictionary 5.8.1 predefined formats [V]: css/variables, scss/*, less/*, javascript/*, typescript/*, android/resources,
   compose/object, ios-swift/{class,enum,any}.swift, flutter/class.dart. There is no WPF or Avalonia XAML format: a custom format is needed.

### Version table (registry date in brackets)

| Tech | Stable | Supported lines | End of support |
|---|---|---|---|
| Angular | 22.3.4 (2026-12-17), CLI 22.3.2, Material/CDK 22.3.5 | 22 active, 21 LTS (21.2.28) | 22: active to 2027-06, LTS to 2028-06. 21: 2027-06. v2-v20 unsupported |
| Vue | 3.5.48 (2026-12-18); 3.6.0-rc.21 is pre-release | latest 3.x | No published dates. Vue 2 EOL 2023-12-31 |
| Vue Router | 5.7.7 (2026-12-24); `v4-latest` 4.6.5 | no table found | [U] |
| Pinia | 4.1.1 (2026-12-16) | no table found | [U] |
| WPF | .NET 11.0.1 (STS) and 10.0.16 (LTS), 2026-12-08 | .NET 10, 11; .NET Framework 4.7-4.8.1 | 10 and 11: 2028-11-14. 4.6.2: 2027-01-12. 4.7-4.8.1: no end date listed |
| Avalonia | 12.2.2 (2026-12-15); 11.3.24 (2026-12-16) | open source: "latest release only", security backports "None" | LTS (5 years) is commercial |
| React Native | 0.89.1 (2026-12-15) | 0.89, 0.88 active; 0.87 end of cycle | 0.86 and older unsupported; no dates |
| Expo | SDK 58 / 58.1.5 (2026-12-22), RN 0.88; SDK 59 beta (RN 0.89), stable planned early January | docs list 58, 57, 56 | support length [U] |
| Flutter | 3.50.4, Dart 3.14.4 (2026-12-21) | current stable only gets security updates | no dates |
| SwiftUI | Xcode 27.3, Swift 6.4, iOS 27.3 SDK; OS 27.3.1 (2026-12-21) | Xcode 27.3 deploys to iOS 15-27 | Apple publishes no EOL dates |
| Compose | BOM 2026.12.00, ui 1.13.1 (2026-12-02), material3 1.5.0, Kotlin 2.5.0, AGP 9.5.3 | no support table found | [U] |

Sources: registry.npmjs.org, api.nuget.org, https://angular.dev/reference/releases, https://angular.dev/reference/versions,
https://vuejs.org/about/releases, https://v2.vuejs.org/eol/, https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core,
https://learn.microsoft.com/en-us/lifecycle/products/microsoft-net-framework, https://avaloniaui.net/support-periods,
https://reactnative.dev/docs/releases, https://docs.expo.dev/versions/latest/, https://expo.dev/changelog/sdk-59-beta,
https://storage.googleapis.com/flutter_infra_release/releases/releases_windows.json, https://github.com/flutter/flutter/security/policy,
https://developer.apple.com/support/xcode/, https://developer.android.com/develop/ui/compose/bom, dl.google.com maven metadata.

### Detection rules (all [J]; the file markers themselves are documented)

Method: parse manifests, never grep raw text. Scan per package/project, skip `node_modules`, `bin`, `obj`, `build`, `Pods`, `.dart_tool`, `dist`.
Report all matches with the project path: monorepos and hybrid apps legitimately match several.

| Profile | Positive (strong) | Supporting | False positives / exclusions |
|---|---|---|---|
| Angular | `@angular/core` in dependencies AND `angular.json` or `project.json` with an `@angular/*` / `@angular-devkit/*` builder | `*.component.ts`, `main.ts` calling `bootstrapApplication` | `angular` (no scope) = AngularJS 1.x. Library: `ng-package.json` or `projectType: library`. Ionic/Capacitor and Nx. File suffix is not reliable: current style guide uses `user-profile.ts` |
| Vue | `vue` in dependencies with major 3 | `*.vue`, `@vitejs/plugin-vue`, `nuxt` (sub-profile) | Major 2 = unsupported, separate path. VitePress docs sites (`vitepress`). `vue` only as transitive or devDependency of Storybook etc. `*.vue` alone in a component library |
| WPF | csproj/vbproj/Directory.Build.props with `<UseWPF>true</UseWPF>` and a `-windows` TFM | `App.xaml` with root `Application` and WPF xmlns; `ApplicationDefinition` | Legacy non-SDK csproj has no UseWPF: look for `PresentationFramework` reference or project type GUID {60dc8134-eba5-43b8-bcc9-bb4bc16c2548} [GUID U]. WinForms host with both flags. The xmlns `http://schemas.microsoft.com/winfx/2006/xaml/presentation` is shared by WinUI/UWP. Test projects may set UseWPF. MAUI uses `UseMaui`, WinUI `UseWinUI` |
| Avalonia | `PackageReference Include="Avalonia"` or `Avalonia.Desktop` (check Directory.Packages.props for the version) | `*.axaml`, xmlns `https://github.com/avaloniaui` | Headless test projects; class libraries; Avalonia XPF runs WPF code; `.xaml` extension is also valid |
| React Native | `react-native` in `dependencies` | `metro.config.js`, `ios/` + `android/`, `app.json` | Libraries put it in peer/devDependencies. `react-native-web` alone = web. Must win over the plain React profile |
| Expo | `expo` in dependencies (implies React Native) | `app.json` with `expo` key, `app.config.*` | `expo-*` module repos. No `ios/`/`android/` = prebuild project, normal |
| Flutter | `pubspec.yaml` with `dependencies.flutter.sdk: flutter` | `lib/main.dart`, `.metadata`, `android/`, `ios/` | Pure Dart packages lack it. `flutter: plugin:` = plugin; `flutter: module:` = add-to-app. `example/` folders |
| SwiftUI | `.xcodeproj`/`.xcworkspace`/`Package.swift` AND `import SwiftUI` with `: App` + `@main`, or `: View` | `Info.plist`, `.xctestplan` | `import SwiftUI` alone occurs in UIKit apps, widgets, and RN/Flutter `ios/` folders. Server Swift has no import |
| Compose | Module applies `org.jetbrains.kotlin.plugin.compose` (or `buildFeatures { compose = true }`) AND `com.android.application`/`library`; resolve aliases in `gradle/libs.versions.toml` | `androidx.compose:compose-bom`, `@Composable` | `org.jetbrains.compose` = Compose Multiplatform, different profile. RN/Flutter `android/` folder. Compose compiler plugin with no Android plugin |

Precedence inside this set [J]: Expo > React Native > React; Flutter/RN roots suppress their own `ios/` and `android/` children; Avalonia > WPF when a project references both.

## 1. Angular

**Versions.** Node `^22.22.3 || ^24.15.0 || ^26.0.0`, TS `>=6.0 <6.1`, RxJS 6.5.3+/7.4+ for v22. Since v22 majors are yearly, support 24 months. `ng update` moves one major at a time [V: angular.dev/reference/releases, /reference/versions].

**Architecture [V: angular.dev/style-guide; packages/core/resources/best-practices.md; adev/src/context/guidelines.md].**
Standalone components, no NgModules. Folders by feature, not by type. One concept per file, `user-profile.ts` + `.html` + `.css` + `.spec.ts`. `inject()` over constructor injection. `protected` for template-only members, `readonly` for inputs/outputs/queries. Angular publishes an official AI instruction file (best-practices.md) and an experimental CLI MCP server: https://angular.dev/ai/develop-with-ai. Good upstream for the profile.
**Components.** `input()`, `output()`, `model()`, `computed()`, `linkedSignal()`; `host` object instead of `@HostBinding`/`@HostListener`; `@if/@for/@switch`; `class`/`style` bindings instead of ngClass/ngStyle; no `CommonModule`.
**State.** Signals locally, `@Service` or `@Injectable({providedIn:'root'})` for shared. NgRx SignalStore 22.0.1 is third party, only if present.
**Data.** `httpResource` / `resource` are public API in v22 (`@publicApi 22.0`). Docs: do not use `httpResource` for POST/PUT, use `HttpClient`. Both cancel stale requests. `resourceFromSnapshots` is still experimental. `@tanstack/angular-query-experimental` is deprecated on npm, replaced by `@tanstack/angular-query`. https://angular.dev/guide/http/http-resource, /guide/signals/resource
**Forms.** Signal Forms (`@angular/forms/signals`) stable in v22 and preferred for new forms; else Reactive forms.
**Routing.** `provideRouter`, lazy routes (`loadComponent`/`loadChildren`), functional guards. https://angular.dev/guide/routing/loading-strategies
**Styling and tokens.** Emulated view encapsulation by default. Tokens become CSS custom properties. Angular Material: `mat.theme()` mixin emits `--mat-sys-*`; override with `mat.theme-overrides`; light/dark via CSS `color-scheme`. Prebuilt M2 themes are kept only for compatibility. Tailwind: `ng add tailwindcss`. https://material.angular.dev/guide/theming, https://angular.dev/guide/tailwind
**Accessibility.** https://angular.dev/best-practices/a11y: native elements first, `@angular/aria` headless directives, CDK a11y (`LiveAnnouncer`, `cdkTrapFocus`), move focus on `NavigationEnd`, `ariaCurrentWhenActive`. Official guidance requires passing all AXE checks and WCAG AA. Automated: `@axe-core/playwright` 4.14.1 (active), `angular-eslint` 22.9.0 template accessibility config (active).
**Testing.** Vitest + jsdom is the CLI default; Karma still supported. `ng test` watches; in CI use `ng test --no-watch` [flag from general CLI knowledge, U]. Browser mode: `ng test --browsers=chromiumHeadless` with `@vitest/browser-playwright`. `ng e2e` has no default runner, it offers Playwright, Cypress, etc. https://angular.dev/guide/testing
**Commands (any OS).** `ng build`, `ng test`, `ng lint` (needs angular-eslint), `ng e2e` after setup.
**Performance.** `budgets` in angular.json fail the build (docs example: initial 250 kB warn / 500 kB error); `NgOptimizedImage`; `@defer`; incremental hydration (default in v22); Angular DevTools profiler. Field metrics: LCP, INP, CLS (other worker).
**Security.** https://angular.dev/best-practices/security: sanitizes by default; `bypassSecurityTrust*` and direct DOM access are review points; CSP nonce or `autoCsp`; Trusted Types; SSR `allowedHosts` (never `*`), `trustProxyHeaders` only behind a strict proxy. Minimum across packages: **22.2.1, 21.2.25, 20.3.36**. Highest contributors: router DoS GHSA-57xq-rjx2-v5xh (high) and platform-server open redirect GHSA-w739-gvwx-grc3 (22.2.1 / 21.2.25); @angular/ssr GHSA-7g7c-h8rr-7p6q (22.1.7 / 21.2.23 / 20.3.36). v19 and older have unpatched high advisories, e.g. GHSA-62vg-58rm-qff7, GHSA-rgjc-h3x7-9mwg.
**Agents get wrong.**
- v22: `OnPush` is the default; do not add it, and use `ChangeDetectionStrategy.Eager` for old behavior.
- v21+: zoneless by default; zone apps need `provideZoneChangeDetection`. v20+: no `standalone: true`.
- v22: `HttpClient` uses fetch, `withFetch` deprecated, `withXhr` for upload progress; `ComponentFactoryResolver`, `createNgModuleRef`, `provideRoutes`, Hammer.js removed; `paramsInheritanceStrategy` = `always`; `CanMatch` third argument required; strict templates default.
- v22.1: `HttpClient.jsonp` deprecated. v21: SSR `bootstrapApplication(App, config, context)`; `lastSuccessfulNavigation` is a signal.
- v22 CLI: webpack builders deprecated; Jest and web-test-runner builders removed; `PORT` env overrides `--port`; SSR returns 400 for unknown hosts.
Source: CHANGELOG.md of angular/angular and angular/angular-cli, 21.0.0 and 22.0.0.
**Limits.** Yearly majors and TS pin; third-party libraries may lag zoneless [J].

## 2. Vue 3 (Router, Pinia)

**Architecture [V].** SFC + `<script setup>` + TypeScript, Vite via `npm create vue@latest`; Vue CLI is in maintenance mode. SSR: docs point to Nuxt (4.7.1). https://vuejs.org/guide/scaling-up/tooling
**Components.** Props down, events up; composables for reuse; keep props stable. https://vuejs.org/style-guide/
**State.** `ref`/`computed` locally, composables, Pinia for shared; Vuex is in maintenance mode. Module-level singleton state leaks between SSR requests. https://vuejs.org/guide/scaling-up/state-management
**Data.** No framework-wide official fetch layer. Vue Router 5 data loaders and the Pinia Colada loader exist but are under `vue-router/experimental` [V]. `@tanstack/vue-query` 5.109.0 is an option if present [J].
**Routing.** Router 5 merges `unplugin-vue-router`; no breaking change for v4 users without file-based routing. Imports move to `vue-router/vite`, `vue-router/unplugin`, `vue-router/experimental`. Router 6 will be ESM only. https://router.vuejs.org/guide/migration/v4-to-v5.html
**Styling and tokens.** `<style scoped>`; tokens as CSS custom properties; `v-bind()` in CSS for dynamic values [J for the token mapping]. Third-party libraries (Vuetify 4.4.2) have their own theme objects.
**Accessibility.** https://vuejs.org/guide/best-practices/accessibility: skip link, landmarks, labels; docs list Lighthouse, WAVE, ARC Toolkit. Automated: `@axe-core/playwright`; `eslint-plugin-vuejs-accessibility` 2.6.3 (2026-10-21, community, active). `vitest-axe` latest stable is 0.1.0 from 2022: do not adopt. `jest-axe` 11.0.0 (2026-07) is maintained.
**Testing.** Vitest (5.1.2) for units and components, `@vue/test-utils` 2.6.0, Playwright for e2e; docs advise not mocking child components. `@testing-library/vue` 8.1.0 dates from 2024-05. https://vuejs.org/guide/scaling-up/testing
**Commands (any OS; create-vue template).** `npm run build` (type-check + vite build), `npm run type-check` (`vue-tsc --build`), `npm run test:unit` (`vitest`, watch mode: use `vitest run` in CI), `npm run test:e2e`. Template `lint` is `eslint . --fix --cache`: it rewrites files, so a read-only gate must call `eslint .` directly.
**Performance.** https://vuejs.org/guide/best-practices/performance: LCP/INP, tree-shaking, route code splitting, prop stability, `v-once`/`v-memo`, `shallowRef`, virtualized lists; app.config.performance and Vue DevTools for profiling.
**Security.** Never use untrusted templates; `v-html`, `:href`, `:style` need trusted or sanitized data. https://vuejs.org/guide/best-practices/security
Minimums: `@vue/server-renderer` **3.5.42** (SSR XSS, GHSA-g2v6-rqmx-r4w6, high; 3.6 line: rc.6). Vite **8.3.7 / 8.2.5 / 8.1.7 / 7.3.8 / 6.4.6** (GHSA-p4f5-76q4-ffq7, critical RCE, published 2026-12-16, only when the dev server is network-exposed with `--host`/`server.host`; Vite 4 and 5 have no fix in their own line). Vitest **4.1.11 / 3.2.6** (UI server and mocker issues). No advisories for vue-router or pinia. Nuxt sub-profile: **4.6.4**; Nuxt 3 has unpatched medium advisories (e.g. GHSA-96x6-fvhx-49hg).
**Agents get wrong.**
- Vue 3.6 and Vapor Mode are release candidates, opt-in (`<script setup vapor>`), no Options API. Do not use in production profiles.
- Pinia 4: ESM only, `@vue/devtools-api` must be installed beside it. Pinia 3 removed `defineStore({id})` and Vue 2 support.
- `unplugin-vue-router` imports are obsolete with Router 5. Vuex, Vue CLI, Vetur are legacy.
- Vue minors may change TypeScript types; the docs suggest locking the minor.
**Limits.** No published support windows, so "supported" can only mean latest 3.x.

## 3. WPF

**Versions.** WPF ships with the .NET Windows Desktop runtime, so .NET support dates apply. Apps on net8.0/net9.0-windows are out of support since 2026-11-10. .NET Framework 4.8.1 follows the Windows component lifecycle.
**Architecture [V].** MVVM with CommunityToolkit.Mvvm 8.4.2 (Microsoft-maintained: `ObservableObject`, `[ObservableProperty]`, `[RelayCommand]`): https://learn.microsoft.com/en-us/dotnet/communitytoolkit/mvvm/. Dependency injection through the Generic Host: remove `StartupUri`, build the host in `Startup`, dispose on `Exit` (docs-desktop `wpf/app-development/how-to-use-host-builder.md`). Prism is third party.
**State and data.** View models with `INotifyPropertyChanged`, `ObservableCollection`, async commands; `HttpClient` via DI; `INotifyDataErrorInfo` for validation. No official server-cache library [J].
**Navigation.** `Page`, `NavigationService`, `Hyperlink`, or view-model driven `ContentControl` + `DataTemplate`. XBAP is legacy. https://learn.microsoft.com/en-us/dotnet/desktop/wpf/app-development/navigation-overview
**Styling and tokens.** `ResourceDictionary` merged in `App.xaml`; keys per token (`Color`, `SolidColorBrush`, `Thickness`, `CornerRadius`, `FontSize`). `StaticResource` for fixed tokens, `DynamicResource` only for values that change at runtime (theme) because lookup costs more [V]. px map to device independent units (1/96 inch) [J]. No Style Dictionary XAML format.
Fluent theme: `ThemeMode` or `PresentationFramework.Fluent;component/Themes/Fluent.xaml`, .NET 9+. Repo guide still calls it experimental; setting ThemeMode in code raises WPF0001. https://learn.microsoft.com/en-us/dotnet/desktop/wpf/whats-new/net90
**Accessibility.** UI Automation via `AutomationPeer` (custom controls override `OnCreateAutomationPeer`), `AutomationProperties.Name/LabeledBy/LiveSetting`, access keys, high contrast. https://learn.microsoft.com/en-us/dotnet/desktop/wpf/controls/ui-automation-of-a-wpf-custom-control
Tools: Accessibility Insights for Windows (recommended by Microsoft over Inspect/AccChecker). `Axe.Windows` NuGet/CLI scans a running process by id: last release 2.4.2 on 2024-11-01, repo pushed 2026-11-05, not archived. It needs Windows and a live window. axe-core and Playwright do not apply, except WebView2 content over CDP.
**Testing.** View models: xUnit v3 / MSTest / NUnit. UI thread tests need STA (`Xunit.StaFact` 4.0.24, community). UI automation: FlaUI 5.0.0 (community, last release 2025-02) or `appium-wincore-driver`. Avoid WinAppDriver. No official Microsoft WPF UI test framework confirmed [U]. No official visual regression tool found [U].
**Commands.** `dotnet build`, `dotnet test`, `dotnet format --verify-no-changes` [standard SDK commands, not re-read today: U]. **Windows only** to run and UI test. Building on Linux/macOS needs `EnableWindowsTargeting` [U]. UI tests need an interactive desktop session.
**Performance.** https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/optimizing-wpf-application-performance: UI virtualization is on for bound ListView/ListBox, and is lost with explicit item containers, mixed container types, `CanContentScroll=false`; TreeView must opt in. Freeze Freezables, share brushes. Metrics to budget: cold and warm startup time, frame time and UI-thread share in the Visual Studio Application Timeline, working set. Microsoft gives no numeric targets; it tells you to set your own.
**Security.** WPF advisory **GHSA-4j9v-h7pp-725h / CVE-2026-70035** (high, 8.8, 2026-10-13, untrusted XAML/XPS): Microsoft.WindowsDesktop.App.Runtime **10.0.13**, 9.0.21, 8.0.32; 11 is fixed from rc.2. Base runtime raises the floor: **10.0.16 / 11.0.1** (GHSA-g8h8-gjm6-rcx9, QUIC). Self-contained apps must be republished to pick up a fix [J]. Never load untrusted XAML with `XamlReader`; `BinaryFormatter` throws since .NET 9; secrets not in config files. https://learn.microsoft.com/en-us/dotnet/standard/serialization/binaryformatter-security-guide
**Agents get wrong.**
- .NET 10: empty `<Grid.RowDefinitions>`/`<Grid.ColumnDefinitions>` fail the build (MC3063); wrong-typed `DynamicResource` (Brush used as Color) now crashes.
- .NET 10 obsoletes some clipboard methods. Mixing WinUI/UWP/MAUI XAML (`x:Bind`, `Spacing`, `ThemeResource`) into WPF [J].
**Limits.** Windows only; Fluent incomplete; no trimming/NativeAOT support confirmed for WPF [U].

## 4. Avalonia (P2)

- **Versions.** Avalonia 12 supports .NET 8+ (10 recommended), mobile targets need .NET 10. Free edition: latest release only. 11.3.x still gets patches in practice (11.3.24), without a commitment. https://docs.avaloniaui.net/docs/supported-platforms. .NET 8 itself is out of support.
- **Accessibility.** Automation peers and `AutomationProperties` (Name, LabeledBy, LiveSetting, HeadingLevel, LandmarkType). Windows UIA, macOS NSAccessibility, Linux AT-SPI2: full; iOS/Android supported; WASM partial. No Avalonia-specific scanner found. Axe.Windows on the Windows build is plausible since it reads UIA, untested [U]. axe-core on the WASM build sees only partial ARIA; Playwright cannot address canvas-drawn controls reliably [J].
- **Testing.** `Avalonia.Headless.XUnit`/`.NUnit` 12.2.2 (xUnit v3, NUnit 4), runs on any OS; Skia headless frames for visual regression. Headless does **not** test accessibility. Appium for e2e (Windows, macOS). `dotnet build`, `dotnet test`.
- **Tokens.** ResourceDictionary/`ThemeDictionaries` in axaml, custom token format [J].
- **Breaking in 12.** `Avalonia.Diagnostics` removed (replacement `AvaloniaUI.DiagnosticsSupport`; Dev Tools need the paid Avalonia Plus tier); compiled bindings on by default; `IBinding` and `InstancedBinding` removed; Direct2D1, Blazor, Tizen packages removed; Android/iOS init changed. https://docs.avaloniaui.net/docs/avalonia12-breaking-changes
- **Security.** GHSA-mw7g-69rw-4282 (medium): Avalonia.Browser fixed in **12.2.2** only, 11.x listed as affected with no fix. GHSA-x3fw-83fm-ggpp (low): Avalonia.Win32 11.3.23 / 12.1.6. These sit in the repo's advisories and did not appear in the global database query, so `dotnet list package --vulnerable` may miss them [J]. Tmds.DBus.Protocol 0.92.0 (high, Linux).
- **Main limitation.** WPF-like but not WPF: selectors-based styles, `StyledProperty`, axaml. WPF snippets do not compile as is.

## 5. React Native and Expo (P2)

- **Versions.** RN keeps the latest 3 minors, about one every two months. Expo SDK 58 = RN 0.88, React 19.3, Node 22.13+, iOS 16.4+, Android 7+, Xcode 26.4+. Expo projects must use `npx expo install`, not a manual `react-native` bump.
- **Accessibility.** `accessibilityLabel`, `accessibilityRole`/`role`, `accessibilityState`, `aria-*`, TalkBack and VoiceOver manual tests. https://reactnative.dev/docs/accessibility. `eslint-plugin-react-native-a11y` last released 2024-11: stale. Use platform tools: Accessibility Scanner, Xcode Accessibility Inspector. axe-core/Playwright only cover the react-native-web build, which does not prove native accessibility [J].
- **Testing.** Jest + React Native Testing Library 14.2.0 (any OS); Expo: `jest-expo`. RNTL 14: React 19+, `render`, `renderHook`, `fireEvent`, `act` are **async and must be awaited**; `UNSAFE_*`, `update` removed. e2e: Detox, Appium, Maestro named by the docs. Detox README officially lists RN 0.77-0.84 only; last npm release 2026-06-16, so 0.88/0.89 is untested. Maestro CLI 2.14.0 (2026-12-14) is active.
- **Commands.** `npx jest`, `npx tsc --noEmit`, `npx eslint .`, `npx expo-doctor` [U, not re-read]. Android build/e2e: emulator or device. iOS build/e2e: **macOS + Xcode**.
- **Breaking.** 0.87: strict TypeScript API default, deep imports into `Libraries/` blocked; `InteractionManager` removed; StatusBar `backgroundColor`/`translucent` removed; Node 22.13+. 0.88: none. 0.89: new community-CLI apps use SwiftPM rather than CocoaPods; `blurOnSubmit` removed (use `submitBehavior`); `ScrollView` automatic inset padding changed; targetSdk 37; more legacy architecture APIs removed. SDK 58: UIScene life cycle, no macOS support yet.
- **Security.** `@react-native-community/cli` **20.0.0 / 19.1.2 / 18.0.1** (critical OS command injection, GHSA-399j-vxmf-hjvr). No secrets in the bundle, use Keychain/Keystore, PKCE for OAuth: https://reactnative.dev/docs/security
- **Tokens.** Style objects in dp, no cascade; JS/TS token module [J].
- **Main limitation.** Real verification needs both platforms; iOS is impossible on Windows/Linux without a cloud build or remote Mac.

## 6. Flutter (P2)

- **Versions.** Android API 24-37, iOS 15-27, Windows 10/11 (https://docs.flutter.dev/reference/supported-platforms). 3.50 needs AGP 9.1.1-9.x, Gradle 9.3.1, KGP 2.4.10, JDK 17; `flutter upgrade` does not update `android/`.
- **Accessibility.** `Semantics`; Guideline API in widget tests: `androidTapTargetGuideline` (48), `iOSTapTargetGuideline` (44), `labeledTapTargetGuideline`, `textContrastGuideline`. Runs without a device. Then Accessibility Scanner and Accessibility Inspector. https://docs.flutter.dev/ui/accessibility/accessibility-testing. Flutter web exposes a semantics tree with ARIA, so axe/Playwright see that layer only when semantics are enabled [J].
- **Testing.** `flutter analyze`, `flutter test` (unit, widget, golden: any OS), `flutter test integration_test` (device, emulator or desktop) [exact command form U]. iOS/macOS builds need macOS.
- **Performance.** 16 ms per frame at 60 Hz (8 build + 8 raster), profile mode, physical device.
- **Breaking.** 3.50 deprecates `package:flutter/material.dart` and `cupertino.dart` in favour of `material_ui` 1.14.0 and `cupertino_ui` 1.1.8; `dart fix --apply --code=migrate_design_widgets`. https://docs.flutter.dev/release/breaking-changes/material-ui-and-cupertino-ui
- **Security.** No current advisories for flutter in the pub ecosystem; only the current stable gets fixes.
- **Tokens.** `ThemeData`/`ColorScheme`, `ThemeExtension` for custom tokens [J]; Style Dictionary `flutter/class.dart`.
- **Main limitation.** Draws its own UI, so DOM or native-widget based tools see only the semantics tree [J].

## 7. SwiftUI (P2)

- **Versions.** Xcode 27.3 needs macOS Tahoe 26.6+, simulators from iOS 17. App Store Connect: SDK 26+ required since 2026-04-28; deployment target iOS 13+ since 2026-09-09. https://developer.apple.com/news/upcoming-requirements/
- **Accessibility.** Standard controls get labels and values; modifiers for the rest. Automated: `XCUIApplication.performAccessibilityAudit(for:_:)` (iOS 17+, macOS 14+) and Accessibility Inspector audits: element description, hit region, contrast, clipped text, traits, Dynamic Type. https://developer.apple.com/documentation/accessibility/performing-accessibility-audits-for-your-app
- **Testing.** Swift Testing for units, XCUITest for UI and audits. `xcodebuild test -scheme <s> -destination 'platform=iOS Simulator,name=<device>'` [flag form U]. Everything needs **macOS + Xcode**; UI tests need a simulator or device. `swift-snapshot-testing` 1.19.7 is third party.
- **State.** `@Observable` (iOS 17+) over `ObservableObject`; can be migrated type by type.
- **Breaking.** Apps built with the 27 SDK must adopt the scene life cycle or they fail to launch, and must have a launch screen. SwiftUI hides most menu item icons on iPadOS 27/macOS 27. https://developer.apple.com/documentation/ios-ipados-release-notes/ios-ipados-27-release-notes
- **Security.** ATS on by default; Keychain for secrets. SwiftUI ships with the OS, so there is no package minimum; current OS patch 27.3.1.
- **Main limitation.** No verification possible off macOS. On Windows the profile can only do static review and must say so.

## 8. Jetpack Compose (P2)

- **Versions.** Use the BOM. Compose compiler = `org.jetbrains.kotlin.plugin.compose`, same version as Kotlin (docs example 2.5.0); 1.13 needs Kotlin 2.2+. AGP 9.5: Gradle 9.6, JDK 17, max API 37. Google Play since 2026-08-31: target API 36.
- **Accessibility.** `ui-test-junit4-accessibility` 1.13.1 + `composeTestRule.enableAccessibilityChecks()` (Compose 1.8+): labels, contrast, touch targets, traversal order. The underlying Accessibility Test Framework is at 4.1.1 from 2024-03, repo last pushed 2024-04. Plus TalkBack and Accessibility Scanner by hand. https://developer.android.com/develop/ui/compose/accessibility/testing
- **Testing.** Compose test v2 APIs (`StandardTestDispatcher`); v1 rules deprecated. `./gradlew test` and `lint` on any OS, `connectedAndroidTest` needs an emulator or device [task names U, standard]. Macrobenchmark 1.5.0 for startup and jank.
- **Navigation.** Navigation 3 (1.2.2 stable) is designed for Compose with an app-owned back stack; navigation-compose 2.10.2 remains.
- **Breaking.** AGP 9 has built-in Kotlin, drop `org.jetbrains.kotlin.android` or opt out; `BasicTextField(value, onValueChange)` and `VisualTransformation` deprecated for `TextFieldState`; Material3 1.5 `Slider` parameter order changed.
- **Security.** No advisories found for androidx.compose.ui.
- **Tokens.** `MaterialTheme` ColorScheme/Typography/Shapes, `CompositionLocal` for extra tokens [J]; Style Dictionary `compose/object`.
- **Main limitation.** Reliable UI and performance evidence needs an emulator or device.

## 9. Not verified

- Support windows for Vue Router, Pinia, Expo SDKs, Compose BOMs, Avalonia 11 open source.
- Deque mobile product coverage (docs pages render by script, only search summaries seen).
- Whether Xcode 27 becomes mandatory for App Store uploads, and when: not on Apple's page today.
- Commands marked [U]; nothing was run. Legacy WPF project GUID.
- "No advisories" means the GitHub Advisory Database returned none; Flutter, Apple and AndroidX also publish elsewhere.
- WindowsDesktop runtime advisories newer than October may sit under the base runtime package; use the monthly .NET patch as the floor.
