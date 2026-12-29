# Structure

The folders of the project stay as they are. These rules are for new parts, and for projects that start.

- **React prescribes no folders.** Whatever the project does is right as long as it does it everywhere. With two ways side by side, find
  out which one is newer and used more, and write down which one counts. (our rule)
- **In a new project, one folder for each topic** that people would name, such as `invoices/`, with its components, state, styles and
  tests. Shared parts get a folder when a second topic uses them, not before. (our rule)
- **Imports go one way:** page, topic, shared parts, helpers. A shared part knows no topic, and one topic does not reach into the
  files of another. (our rule)
- **Split by what changes together.** A component should be concerned with one thing; when it grows, break it up
  ([React](https://react.dev/learn/thinking-in-react#step-1-break-the-ui-into-a-component-hierarchy), 2026-12-29)
- **A custom hook shares logic, not state.** Each call has its own state. Name it after its purpose, not after a moment such as
  `useMount` ([React](https://react.dev/learn/reusing-logic-with-custom-hooks), 2026-12-29)
- **No new barrel files** (`index.ts` that only passes on others). Vite has to load every file behind them. Import the file itself
  ([Vite](https://vite.dev/guide/performance#avoid-barrel-files), 2026-12-29)
- **Paths:** by itself, Vite does not read `paths` of `tsconfig.json`. An alias has to stand there and in `resolve.alias`. From Vite 8 on,
  `resolve.tsconfigPaths: true` does it instead. See what the project has before you use an alias
  ([Vite 8](https://vite.dev/guide/features#paths), [Vite 7](https://v7.vite.dev/config/shared-options#resolve-alias), 2026-12-29)
- **`isolatedModules: true` is needed,** because Vite translates each file by itself: no `const enum` across files, and types are imported
  with `import type` ([Vite](https://vite.dev/guide/features#isolatedmodules), 2026-12-29)
- **Starting a product:** React recommends a framework for new apps. Vite alone means that routing, loading and splitting are
  yours to solve. That fits a client without server rendering. Write the reason into the architecture
  ([React](https://react.dev/learn/build-a-react-app-from-scratch), 2026-12-29)
