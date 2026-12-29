# Testing

- **Test what people see and do.** Find elements by role and name, not by class or component. React recommends Testing Library
  ([React](https://react.dev/blog/2024/04/25/react-19-upgrade-guide#deprecated-react-test-renderer), 2026-12-29)
- **`react-test-renderer` is deprecated** and no longer maintained. Tests that use it can stay. Write no new ones with it
  ([React](https://react.dev/warnings/react-test-renderer), 2026-12-29)
- **Testing Library fits the React version:** 12 for React 17 and older, 13 or later for React 18, 16.1 or later for React 19
  ([package](https://www.npmjs.com/package/@testing-library/react), 2026-12-29)
- **From React 19 on, `act` comes from `react`,** and the rest of `react-dom/test-utils` is gone. Testing Library calls it for you
  ([React](https://react.dev/blog/2024/04/25/react-19-upgrade-guide#removed-react-dom-test-utils), 2026-12-29)
- **Which test for what:** rules without a screen in a unit test, one component with many cases in a component test, everything that a person
  does across the page in a browser test. (our rule)
- **Let the browser tests run against the built app,** with the answers of the server given by the test. Name the browser that they use here and in
  CI. (our rule)
- **Run the browser tests once on Linux before the push,** or on any system also in Verdana, which is about as wide as DejaVu Sans,
  and once with wide text spacing: the fallback typeface of Linux can be a fifth wider and cut texts off. (our rule)
- **Test the awkward answers:** late, twice, in the wrong order, empty, an error without a body. (our rule)
- **Wait for the answers that are on their way before you move the clock** of the page (`page.clock`), except where the
  test is about an answer that does not come. Otherwise the app gives up waiting on a slow
  computer, and the test fails now and then. To find such tests, slow the browser down once (`Emulation.setCPUThrottlingRate`). (our rule)
- **Tag a browser test with its criterion,** such as `@AC-book-y7mk`: see [checks in a browser](../../docs/browser-checks.md). In
  Vitest the tag stands in the title: see [verdicts from Vitest and Jest](../../docs/unit-test-reports.md#tag-the-tests). (our rule)
- **Vitest uses the configuration of Vite.** Plugins and aliases need no second place. Look in `vite.config` for `test` before you add a
  file ([Vitest](https://vitest.dev/guide/#configuring-vitest), 2026-12-29)
- **The linter finds what tests miss.** `eslint-plugin-react-hooks` also reports what the React Compiler cannot handle. If it is missing,
  propose it and go on without it ([React](https://react.dev/reference/eslint-plugin-react-hooks), 2026-12-29)
