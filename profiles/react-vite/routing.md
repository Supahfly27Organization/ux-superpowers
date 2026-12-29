# Routing

- **Use the router that is there, in its version.** The major versions of React Router differ, so read the documentation of the
  installed one. Version 8 needs React 19.2.7 and Node 22.22: it comes only with a decision of the team
  ([package](https://www.npmjs.com/package/react-router), 2026-12-29)
- **Without a router, one screen needs none.** From the second address on, people expect links, the Back button and reload to work. React
  names React Router and TanStack Router. Which one, or none, is a decision of the team
  ([React](https://react.dev/learn/build-a-react-app-from-scratch#routing), 2026-12-29)
- **What people want to share or find again stands in the address:** the page, a search, the open item. Not what they are typing.
  (our rule)
- **The server has to answer every address with `index.html`.** Vite does that in development and in the preview, so a missing setting
  shows only after the release ([Vite](https://vite.dev/config/shared-options#apptype), 2026-12-29)
- **Under a path such as `/app/`,** set `base` in Vite, and give the router the same value from `import.meta.env.BASE_URL`
  ([Vite](https://vite.dev/guide/build#public-base-path), 2026-12-29)
- **Load a page when it is opened:** `const Reports = lazy(() => import('./Reports.tsx'))`, outside of any component and with a `Suspense`
  around it. The file needs a `default` export ([React](https://react.dev/reference/react/lazy), 2026-12-29)
- **After a release, an open tab asks for files that are gone.** Handle `vite:preloadError`, for example with one reload, and serve
  `index.html` with `Cache-Control: no-cache` ([Vite](https://vite.dev/guide/build#load-error-handling), 2026-12-29)
- **After a change of page, set the title and move the focus.** The browser does neither when only the address changes. See
  [accessibility](accessibility.md). (our rule)
