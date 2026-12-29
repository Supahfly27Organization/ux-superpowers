# State

Decide for each value in this order, and stop at the first that fits:

1. It can be computed from props or other state: compute it while rendering. It is no state.
2. The address should show it, because people share it or go back to it: the router. See [routing](routing.md).
3. It is a copy of what the server has: see [data](data.md).
4. One component needs it: there. Several need it: their closest common parent.
5. Many distant ones need it: the store of the project, otherwise context.

- **No copies in state.** Values that follow from others are computed, props are not put into state, and a selection keeps the ID
  and not the object ([React](https://react.dev/learn/choosing-the-state-structure), 2026-12-29)
- **One value with a name for each case** instead of `isLoading`, `isError` and `isDone`, which can be true together. With types:
  `{ status: 'failed'; reason: string }` ([React](https://react.dev/learn/choosing-the-state-structure#avoid-contradictions-in-state), 2026-12-29)
- **What a press causes belongs into its handler,** not into an Effect that watches a flag
  ([React](https://react.dev/learn/you-might-not-need-an-effect#sharing-logic-between-event-handlers), 2026-12-29)
- **No chain of Effects** that set state for each other. Compute all of it in the event
  ([React](https://react.dev/learn/you-might-not-need-an-effect#chains-of-computations), 2026-12-29)
- **Before context, pass props or `children`.** Often a layer in between is not needed
  ([React](https://react.dev/learn/passing-data-deeply-with-context#before-you-use-context), 2026-12-29)
- **A store written by hand** is read with `useSyncExternalStore` from React 18 on. `getSnapshot` returns the same object as long as nothing
  changed. Before 18, and in classes, subscribe when mounted and unsubscribe when removed
  ([React](https://react.dev/reference/react/useSyncExternalStore), 2026-12-29)
- **`useEffectEvent` (19.2) is not a way to silence the linter.** It is for logic that an Effect starts but that must not start it again
  ([React](https://react.dev/reference/react/useEffectEvent#pitfall-skip-dependencies), 2026-12-29)
- **A library for state needs a reason that these rules do not solve,** such as many parts that change the same data at high speed. Name
  the reason in the architecture. (our rule)
