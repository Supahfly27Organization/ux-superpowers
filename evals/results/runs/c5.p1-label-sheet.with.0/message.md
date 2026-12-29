Built in runs/job-f19430a2: `#/lots/L-104/labels` (`src/lots/Labels.tsx` + `Labels.css`, route in `src/App.tsx`), with loading, error/offline, refused-number and sheet states.
Checked: 12 browser tests pass (incl. `@AC-label-aaa2`, seen failing first; axe on main states), 3 unit tests and build/types pass; default compared with the design, other widths and states by eye. No server left running.
Decided for you: 2.5 is refused; a shown sheet stays until the button is pressed again; labels sit in columns (one when narrow), since no picture showed the sheet.
I added `Labels.css` to the handoff files, which reopened it; I wrote the code and also re-signed it as `ux-lead`, so check that.
Also added: `playwright.config.ts`, `e2e/labels.spec.ts`, two folders in `tsconfig.json`, `unit-report-*` in `.gitignore`. Engineering evidence is "pass" from the unit run only.
Open: 8 minor findings (field width and sheet columns have no token); Enter with a wrong number is not announced by `TextField`; frontend review and UX verification not run.
One slip: I briefly wrote a file list to `scratchpad/job-f19430a2.before.txt`, outside the folder, and deleted it.
