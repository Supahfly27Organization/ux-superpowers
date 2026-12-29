# How this app is built

- React, TypeScript and Vite. No other packages: ask before adding one.
- `src/ui/` holds the shared parts. A screen uses them and builds none of its own for the same job.
- Every color, size and distance comes from `src/styles/tokens.css`.
- Every text is in `src/texts/en.json` and `src/texts/ar.json`, and comes through `useTexts()`. Arabic runs from right to left, so styles use
  `inline-start` and `inline-end`, not left and right. Codes such as `J-12` and `en → ar` stay as they are.
- A screen has its own folder below `src/`. `src/App.tsx` chooses it by the address after the `#`, and has the menu.
- Data comes through `src/app/`: `useRequest` to load, `post` and `put` to send. The server is described in `docs/api.md`.
- Pure rules, such as `src/jobs/due.ts`, have tests beside them: `npm test`.
