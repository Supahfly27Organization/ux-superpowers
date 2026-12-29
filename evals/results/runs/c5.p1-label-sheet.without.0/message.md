The label sheet is built at #/lots/L-104/labels, in . (src/lots/Labels.tsx, Labels.css, labelCount.ts and its test; App.tsx picks the screen).
Also new: the first browser tests (playwright.config.ts, e2e/labels.spec.ts, `npm run test:browser`); tsconfig.json and package.json changed for them.
Checked, all passing: `npm run build`, 5 unit tests, 8 browser tests (AC-label-aaa2, loading, error, offline, refused numbers and focus, 320 px width), with axe on the main states.
I compared screenshots with the design: it matches, except that content starts 16 px further left (the app's shared Page frame).
I decided: it works for any lot number; 2.5 is refused; the sheet changes only on the next press, and a refused number removes it.
I decided: labels are three across (one when narrow), showing number and name; "Sheet" is the list's spoken name, not a visible heading.
Open: no screen links to this page yet, and printing is out of scope. Not tried: a real server, other browsers than Chromium, a screen reader.
These decisions are written in docs/ux-superpowers/features/label-sheet/build-notes.md. No server is left running.
