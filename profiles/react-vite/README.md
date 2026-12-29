# Profile: React with Vite

For a client that React draws and Vite builds, mostly in TypeScript. Read this file, then only the topic that you need.

**What wins:** first `project/frontend-architecture.md`, then what the code does, then this profile. A rule here is no reason to change
code that works, and never a reason to upgrade or to add a package. If the task needs either, write it down as an open decision.

## Topics

| File | Read it when you |
|---|---|
| [structure](structure.md) | decide where code goes and what may import what |
| [components](components.md) | write or change a component |
| [tokens](tokens.md) | style something, or bring in colors, sizes and themes |
| [state](state.md) | decide where a value lives |
| [data](data.md) | load or send something |
| [routing](routing.md) | add a page or an address |
| [accessibility](accessibility.md) | build anything that people operate |
| [performance](performance.md) | have measured that something is slow |
| [testing](testing.md) | write tests |
| [security](security.md) | show foreign content, use settings or handle a sign-in |

## Detection

`ux stack` calls a folder `react-vite` when React is its framework and Vite builds it:

- Its `package.json` lists `react` and `vite`. In a monorepo `vite` can stand in a `package.json` above it, if the folder has a `vite.config`.
- With webpack, `react-scripts`, Rspack, Rsbuild or Parcel beside Vite, one of its scripts has to start `vite`.
- Next.js, React Native, Astro, React Router as a framework, Remix, TanStack Start and Gatsby bring a build of their own: never `react-vite`.

`value` is the range in `package.json`, `resolved` the installed version. Only the installed version tells which rules below hold.

A topic that `ux stack` leaves empty is not proof: plain CSS, CSS Modules and a store written by hand are in no `package.json`. Look at the code.

## Versions

Written for React 19 with Vite 7 or 8. Older projects are normal: keep them, and leave out what their version does not have.

| Installed | What is different |
|---|---|
| React 19.3 | `ViewTransition`, refs on Fragments, Trusted Types reach the browser ([release](https://react.dev/blog/2026/09/09/react-19-3)) |
| React 19.2 | `useEffectEvent`, `<Activity>` ([release](https://react.dev/blog/2025/10/01/react-19-2)) |
| React 19 | `ref` is a normal prop, functions as `action` of a form, `use`, `<title>` from any component ([release](https://react.dev/blog/2024/12/05/react-19)). `propTypes` are ignored without a word; `defaultProps` of functions, string refs and `ReactDOM.render` are gone ([guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide)) |
| React 18 | `createRoot`, `useId`, `useTransition`, `useSyncExternalStore` ([release](https://react.dev/blog/2022/03/29/react-v18)). A component needs `forwardRef` to take a `ref` |
| React 17 and older | None of the above. `ReactDOM.render` and `prop-types` are right here. Testing Library stays below 13 |
| Vite 8 | Rolldown and Oxc replace Rollup and esbuild. `build.rollupOptions` is now `build.rolldownOptions`, and the object form of `manualChunks` is gone ([guide](https://vite.dev/guide/migration)) |

All read on 2026-12-29. Security fixes: React backports them to every affected major
([policy](https://react.dev/community/versioning-policy)). Vite sends security fixes to the current minor and the two before it, and
to the latest minor of the two majors before ([releases](https://vite.dev/releases)).

## Commands

The scripts of the project come first: `ux stack` lists them, and `package.json` shows what each one really does. Only if there is none:

| Check | Without a script |
|---|---|
| Types | `npx --no-install tsc --noEmit`, or `tsc -b` when `tsconfig.json` has `references` |
| Unit tests | `npx --no-install vitest run`. Without `run` it keeps watching |
| Lint | The linter that has a config file: ESLint, Oxlint or Biome |
| Build | `npx --no-install vite build` |
| Browser tests | `npx --no-install playwright test`, against the built app |

- **A build proves no types.** Vite removes types without checking them ([Vite](https://vite.dev/guide/features#transpile-only), 2026-12-29).
- `--no-install` keeps `npx` from fetching a tool that is missing. Then the check is "not run, blocked".
- With pnpm, Yarn or Bun, use their own way to run a tool.

## Known limitations

- Client only. For server rendering, Server Components or a framework there is no profile yet.
- Nothing here was measured in your project. Vite serves other code in development than it builds, so judge speed by the build.
- The rules on accessibility do not replace a check with a keyboard and a screen reader.
- Libraries have rules of their own. Read the documentation of the installed version.

## Official documentation

[react.dev](https://react.dev), for older versions [18.react.dev](https://18.react.dev) · [vite.dev](https://vite.dev/guide/), for Vite 7
[v7.vite.dev](https://v7.vite.dev) · most pages of react.dev and vite.dev also exist as Markdown: add `.md` to the address.
