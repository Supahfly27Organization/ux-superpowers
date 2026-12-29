# Accessibility

The target is that of the project, otherwise WCAG 2.2 AA. Tools find only a part: nothing here proves that the app conforms.

- **Elements first:** `button`, `a` with `href`, `label`, `dialog`. A `div` with `onClick` has no name, no focus and no keyboard. (our rule)
- **IDs for `label`, `aria-describedby` and errors come from `useId`** (React 18 and later), so that a component can stand twice on a page. Not
  for keys of lists ([React](https://react.dev/reference/react/useId), 2026-12-29)
- **`htmlFor` and `className`, but `aria-*` and `data-*` with a hyphen**
  ([React](https://react.dev/reference/react-dom/components/common), 2026-12-29)
- **A new page gets a title.** From React 19 on, render one `<title>` with a single text: `` <title>{`Invoice ${id}`}</title> ``. Never two at the
  same time. Before 19, set `document.title` ([React](https://react.dev/reference/react-dom/components/title), 2026-12-29)
- **Move the focus on purpose:** to the heading after a change of page, to the first wrong field after a failed form, and back to the button
  after a dialog closes. Focus is lost when its element leaves the page. (our rule)
- **Messages that appear by themselves need a live region** that is in the page before the text arrives: `role="status"`, for errors
  `role="alert"`. (our rule)
- **While something is sent,** keep the button in place and in focus. An element with `disabled` loses the focus: `aria-disabled` with
  a handler that does nothing keeps it. (our rule)
- **`<Activity mode="hidden">` (19.2) hides with `display: none`,** so its content is not read out and cannot be reached
  ([React](https://react.dev/reference/react/Activity), 2026-12-29)
- **Test what the browser says about names and roles** with Playwright and axe-core in the real page. jsdom has no layout, so it cannot
  judge contrast, size or what is covered. (our rule)
