# Example: an app that exists

A .NET solution with one client in `client/`, a web shop. The next feature is a button "Order again". `ux stack` printed:

```text
client: React with Vite
  - Router: react-router-dom
  - State and data: @tanstack/react-query
  - Styling: no known package, so look at the code
  - Tests: vitest, @testing-library/react, @playwright/test
  - Linter: eslint
  Versions:
    - react ^18.2.0, installed: 18.3.1
    ...
```

## The document

```markdown
# Frontend architecture

The client in `client/`. The server is `Shop.Server` in the same solution. Paths are relative to `client/`.

## Stack

| Topic | Used | | Shown by, or reason |
|---|---|---|---|
| Framework | React 18.3, function components | kept | `src/main.tsx` |
| Language | TypeScript 5.4, strict | kept | `tsconfig.json` |
| Build | Vite 5.4 | kept | `vite.config.ts` |
| Router | React Router 6.26, all routes in one file | kept | `src/routes.tsx` |
| Server data | TanStack Query 5 | kept | `src/orders/useOrders.ts` |
| Other state | `useState`. No store | kept | `src/checkout/AddressStep.tsx` |
| Styling | CSS Modules | kept | `src/orders/OrderList.module.css` |
| Unit tests | Vitest 2, Testing Library 16 | kept | `src/orders/OrderList.test.tsx` |
| Browser tests | Playwright 1.64, in Chromium here and in CI | kept | `playwright.config.ts` |

## Folders and boundaries

| Folder | Holds | May import |
|---|---|---|
| `src/pages/` | One file for each route. Puts topics together | topics, `ui`, `server` |
| `src/orders/`, `src/checkout/` | One topic: components, hooks, styles, tests | `ui`, `server`. Not another topic |
| `src/ui/` | Buttons, fields, dialogs. Knows no topic | nothing of ours |
| `src/server/` | Types and requests, made from the contract by `npm run contract`. Never edited by hand | nothing of ours |

All kept. Every topic keeps to it except the file under Exceptions.

## Where new parts go

| Part | Place | Model |
|---|---|---|
| Page | `src/pages/`, route in `src/routes.tsx` | `src/pages/OrdersPage.tsx` |
| Component of a topic | Folder of the topic, one `.module.css` beside it | `src/orders/OrderList.tsx` |
| Component for several topics | `src/ui/` | `src/ui/Button.tsx` |
| Reading from the server | A hook of the topic with `useQuery` | `src/orders/useOrders.ts` |
| Changing something on the server | A hook of the topic with `useMutation`. It invalidates the lists that it changes | `src/checkout/useSaveAddress.ts` |
| Unit test | Beside the file, `*.test.tsx` | `src/orders/OrderList.test.tsx` |
| Browser test | `e2e/`, one file for each topic | `e2e/checkout.spec.ts` |

## State and data

- **Kept:** a half-filled form stays in `sessionStorage`, one key for each form (`src/checkout/useDraft.ts`).
- **Kept:** in production the server delivers the client from `wwwroot` (`Shop.Server.csproj`).

## Styling

- **Kept:** colors and sizes are custom properties in `src/ui/theme.css`. A dark theme overrides them there under `[data-theme="dark"]`.
- **New:** icons are components in `src/ui/icons/`. Reason: two topics hold the same SVG as text, and every new design brings icons.

## Tests and commands

| Command, in `client/` | Covers | |
|---|---|---|
| `npm run build` | Types and build (`tsc -b && vite build`) | kept |
| `npm test` | Unit tests. Watches: use `npm test -- --run` in scripts | kept |
| `npm run e2e` | Browser tests against the built client, with a real test server | kept |
| `npm run lint` | ESLint, with the rules for hooks | kept |

## Exceptions

- `src/checkout/PriceChart.tsx` draws with a library that was copied into `src/vendor/`, and has its styles in a global file.

## Open

| Question | Who decides | Until then |
|---|---|---|
| Do the terminals in the shops, with Chrome 109, have to run the client? Some new CSS does not work there | Head of the shops | Yes. Nothing that needs a newer Chrome |
```

## What was not written into it

- That "Order again" needs a new request, and what happens when an article is sold out. This went into the reply, for the handoff.
- Zustand and Tailwind. Nothing here needs them.
- That the sum in `OrderList.tsx` is rounded for each row. A fault for a bug report, so it went into the reply too.

## The reply

> The document is written. `foundation` is open until you sign it. `npm run build` and `npm run lint` passed, all 38 unit tests passed. I did not
> run the browser tests: they need the test server.
>
> For "Order again": the server has no request to repeat an order. The handoff needs one.
>
> One fault: the sum in `OrderList.tsx` can differ from the invoice by a cent, because each row is rounded.
