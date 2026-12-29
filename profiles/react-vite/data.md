# Data

- **Use the way that the project loads data,** whatever it is. A second way beside it soon behaves differently. (our rule)
- **Loading in an Effect needs a cleanup** that ignores or aborts the old request. Otherwise a late answer overwrites a newer one
  ([React](https://react.dev/learn/synchronizing-with-effects#fetching-data), 2026-12-29)
- **A request that changes something starts in the event handler.** In an Effect it is sent again when the component comes back, and
  twice in Strict Mode ([React](https://react.dev/learn/you-might-not-need-an-effect#sending-a-post-request), 2026-12-29)
- **Parent and child that load one after the other make people wait twice.** Load side by side, or in the loader of the router if there is
  one ([React](https://react.dev/learn/build-a-react-app-from-scratch#data-fetching), 2026-12-29)
- **When a cache is worth a library:** several screens show the same data, it has to be fresh again by itself, or pages load ahead. React
  names TanStack Query, SWR and RTK Query. For a few requests on a few screens the helper is enough. The team decides
  ([React](https://react.dev/learn/build-a-react-app-from-scratch#data-fetching), 2026-12-29)
- **`use(promise)` (19) needs a promise that is kept outside the render.** One that is created while rendering is new each time, and the
  waiting state never ends ([React](https://react.dev/reference/react/use#caching-promises-for-client-components), 2026-12-29)
- **`Suspense` does not notice a request in an Effect or a handler.** It works with `lazy`, with `use` and with libraries that support it
  ([React](https://react.dev/reference/react/Suspense), 2026-12-29)
- **A function as `action` of a form (19) empties uncontrolled fields after success.** Before 19, use `onSubmit`
  ([React](https://react.dev/reference/react-dom/components/form), 2026-12-29)
- **Check what comes from outside where it comes in.** A TypeScript type of an answer is a claim, not a check. (our rule)
- **In development, `server.proxy` passes requests on to the server.** The built app does not have it: write down how both come together
  there ([Vite](https://vite.dev/config/server-options#server-proxy), 2026-12-29)
