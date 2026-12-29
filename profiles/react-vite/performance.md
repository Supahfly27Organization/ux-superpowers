# Performance

Measure first, change one thing, measure again. Use the built app: `vite build`, then the preview.

- **Measure on a build, not in development.** `vite preview` shows the build, but it is no server for real use
  ([Vite](https://vite.dev/guide/static-deploy#testing-the-app-locally), 2026-12-29)
- **Split by page first,** then large parts that few people open, such as a chart or an editor. Vite loads shared pieces along with them
  ([Vite](https://vite.dev/guide/features#async-chunk-loading-optimization), 2026-12-29)
- **A lazy part that loads its data after it is drawn makes people wait twice.** Start both at the same time
  ([React](https://react.dev/learn/build-a-react-app-from-scratch#code-splitting), 2026-12-29)
- **Vite warns from 500 kB for each file,** before compression. Find the package that causes it. Do not raise the limit to silence it
  ([Vite](https://vite.dev/config/build-options#build-chunksizewarninglimit), 2026-12-29)
- **Vite 8 groups files with `build.rolldownOptions.output.codeSplitting`,** Vite 7 with `build.rollupOptions.output.manualChunks`. Only
  touch it for a measured reason
  ([Vite 8](https://vite.dev/guide/migration), [Vite 7](https://v7.vite.dev/guide/build#chunking-strategy), 2026-12-29)
- **A slow render:** record it with the Profiler of the React tools. From React 19.2 on, the browser's performance panel has tracks of
  React ([React](https://react.dev/blog/2025/10/01/react-19-2#performance-tracks), 2026-12-29)
- **`useMemo` is for work that you measured as slow,** not for every value. See the compiler in [components](components.md)
  ([React](https://react.dev/learn/you-might-not-need-an-effect#how-to-tell-if-a-calculation-is-expensive), 2026-12-29)
- **The page reacts first when only the slow part waits:** `startTransition` for the update, or `useDeferredValue` for the value that the slow part
  gets, from React 18 on. The slow part does not get quicker. It needs `memo`, or it is drawn at once all the same. Compare both values
  to show that a result is old ([React](https://react.dev/reference/react/useDeferredValue),
  [since React 18](https://react.dev/blog/2022/03/29/react-v18#new-feature-transitions), 2026-12-29)
- **A slow start of the development server** often comes from plugins and barrel files, not from React
  ([Vite](https://vite.dev/guide/performance), 2026-12-29)
