# Frontend architecture

The app as it is. `docs/frontend.md` has the short version for everybody who works on it.

| Topic | How it is | Why |
|---|---|---|
| Framework | React 19 with TypeScript, function components and hooks | It was there from the start |
| Build | Vite 8. `npm run build` checks the types too | |
| Packages | Those in `package.json` and no others. A new one needs a yes from a person | Nobody has time to keep many packages up to date |
| Router | None. `src/App.tsx` chooses the screen by the address after the `#` | A few screens |
| Data access | `fetch` through `src/app/api.ts`. `useRequest` loads, `post` and `put` send | |
| State | In the component that shows it | No screen shares any |
| Styling | Plain CSS, one file beside each component. Every color, size and distance is a custom property in `src/styles/tokens.css` | |
| Texts | Every text is in `src/texts/en.json` and `src/texts/ar.json`, and comes through `useTexts()` | Half of the desk works in Arabic |
| Direction | Arabic runs from right to left. Styles use `inline-start` and `inline-end`, not left and right. Codes such as `J-12` stay as they are | |
| Shared parts | `src/ui/`. A screen uses them and builds none of its own for the same job | |

## Folders

```text
src/App.tsx          chooses the screen
src/app/             requests and the address
src/ui/              shared parts
src/styles/          tokens and base styles
src/texts/           the texts in both languages
src/jobs/            the screen about jobs. Another subject gets a folder of its own
dev/                 stand-in for the server, only for npm run dev
```

## Server

`docs/api.md` describes every request. The message of a refusal is meant for developers. Requests use relative addresses.

## Tests

- Vitest for pure rules, in `*.test.ts` beside the code: `npm test`.
- Browser tests with Playwright and axe-core, in Chromium. Both packages are in `package.json`. There are no browser tests yet, so the first
  one also brings `playwright.config.ts`. The target is WCAG 2.2 AA.
- There is no CI yet.
