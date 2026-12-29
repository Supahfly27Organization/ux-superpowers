# How this app is built

- React, TypeScript and Vite. No other packages: ask before adding one.
- `src/ui/` holds the shared parts. A screen uses them and builds none of its own for the same job.
- Every color, size and distance comes from `src/styles/tokens.css`. A value from elsewhere is replaced by the token that is meant.
- A screen has its own folder below `src/`, with its styles beside it. `src/App.tsx` chooses the screen by the address after the `#`.
- Data comes through `src/app/`: `useRequest` to load, `post` and `put` to send. The server is described in `docs/api.md`.
- Pure rules, such as `src/lots/viability.ts`, have tests beside them: `npm test`.
