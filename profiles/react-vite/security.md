# Security

Everything in the browser can be read and changed by the person in front of it. The server decides what is allowed.

- **`VITE_` means public.** These values are written into the built files as text. No key and no password gets this prefix, and
  `envPrefix` is not widened ([Vite](https://vite.dev/guide/env-and-mode#env-variables), 2026-12-29)
- **All of them are text:** `import.meta.env.VITE_BETA` is `"false"`, which counts as true
  ([Vite](https://vite.dev/guide/env-and-mode#env-variables), 2026-12-29)
- **`.env.local` and `.env.*.local` stay out of git**
  ([Vite](https://vite.dev/guide/env-and-mode#env-files), 2026-12-29)
- **`dangerouslySetInnerHTML` only with cleaned content** from one place that does the cleaning. Text in braces is shown as text and
  needs none of this
  ([React](https://react.dev/reference/react-dom/components/common#dangerously-setting-the-inner-html), 2026-12-29)
- **Check addresses that come from data** before they become `href` or `src`: allow `https:` and `mailto:`, not whatever parses. The same
  holds for "go back to" after a sign-in: only paths of the app itself. (our rule)
- **A sign-in belongs into a cookie that scripts cannot read** (`HttpOnly`, `Secure`, `SameSite`), set by the server. What is in
  `localStorage` every script on the page can read. If the project does it differently, report it and do not change it along the way. (our rule)
- **A security policy with a nonce** needs `html.cspNonce`, and the server puts in a new value for each answer. Never allow `data:` for
  scripts ([Vite](https://vite.dev/guide/features#content-security-policy-csp), 2026-12-29)
- **From React 19.3 on, Trusted Types work:** with `require-trusted-types-for 'script'` the browser refuses plain text where HTML is set
  ([React](https://react.dev/blog/2026/09/09/react-19-3#trusted-types-support), 2026-12-29)
- **Source maps are off in a build by default.** With `true`, everybody can read the source. `'hidden'` leaves out only the hint to
  them, so do not publish the files ([Vite](https://vite.dev/config/build-options#build-sourcemap), 2026-12-29)
- **Known holes:** `npm audit` lists them for the installed versions. Report what concerns the task. An update is a decision of its own.
  (our rule)
