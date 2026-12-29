# Tokens and styling

- **The project's way of styling stays:** plain CSS, CSS Modules, Sass, Tailwind or a component library. React prefers none of them, and a second
  one beside it costs more than it brings. (our rule)
- **Each approved value stands once,** where the project keeps such values. Components use its name. On the web that is mostly a custom
  property: (our rule)

  ```css
  :root { --color-action: #0b5fff; }
  .button { background: var(--color-action); }
  ```

- **Translate a `TOK` node by its role, not by its value.** `TOK-action` becomes `--color-action`, not `--blue-500`. If the project has a name
  for this role, use that one. (our rule)
- **A dark theme overrides the custom properties in one place,** by `prefers-color-scheme` or an attribute on the root element. Components
  do not ask which theme is on. (our rule)
- **CSS Modules need the ending `.module.css`.** Every other CSS file is global, wherever it is imported. Then a prefix for each
  component keeps names apart ([Vite](https://vite.dev/guide/features#css-modules), 2026-12-29)
- **Inline `style` only for values that are known when the app runs,** such as a width in percent
  ([React](https://react.dev/reference/react-dom/components/common#applying-css-styles), 2026-12-29)
- **CSS follows its component:** styles that only a lazy page imports are loaded with that page
  ([Vite](https://vite.dev/guide/features#css-code-splitting), 2026-12-29)
- **Check new CSS against the browsers of the project.** Vite 8 builds for Chrome and Edge 111, Firefox 114 and Safari 16.4, Vite 7
  for Chrome and Edge 107, Firefox 104 and Safari 16. Neither adds polyfills
  ([Vite 8](https://vite.dev/guide/build#browser-compatibility), [Vite 7](https://v7.vite.dev/guide/build#browser-compatibility), 2026-12-29)
- **Small images become `data:` addresses** below 4 KiB. A strict security policy has to allow that, or
  `build.assetsInlineLimit` is 0 ([Vite](https://vite.dev/guide/features#content-security-policy-csp), 2026-12-29)
