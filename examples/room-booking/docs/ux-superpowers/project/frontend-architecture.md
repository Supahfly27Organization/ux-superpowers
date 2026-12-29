# Frontend architecture

One small app with one screen, which runs in the browser only. The server exists already and is not part of this project.

| Topic | Decision | Why |
|---|---|---|
| Language | TypeScript in strict mode | Asked for |
| Framework | React 19, function components and hooks | Asked for |
| Build | Vite 8, Node 22.12 or newer | The result is a folder of static files that any web server can deliver |
| Packages | npm. Exact versions in `package.json`, no lockfile: `.npmrc` sets `save-exact=true` and `package-lock=false` | Asked for. The packages that our packages need are not pinned by this, so two installs can differ there |
| Router | None | One screen |
| Data access | `fetch` in `src/api/`. No library | Two requests |
| State | One reducer for the screen, with one named case for each state. No library | A screen can then never be "loading" and "booked" at once |
| Styling | Plain CSS. Values such as colors stand once, as custom properties, in `src/styles/tokens.css`. One `.css` file next to each component, class names start with the name of the component | No extra tool for one screen |
| Windows | One markup for all. The phone is the plain CSS. What a tablet and a laptop do differently stands in container queries on the width of the page, in `rem`, at the end of each file | Text that is twice as large gets the arrangement of a phone, because it needs the room. A phone on its side is told apart by its height |
| Fonts, icons | From the system or in the project. Nothing is loaded from other servers | The app runs in the company network |

## Folders

```text
openapi.json                contract with the server
index.html
src/main.tsx                starts the app
src/api/                    requests, types, translation of failures
src/book-now/               the screen, its parts and its reducer
src/styles/                 tokens and base styles
dev/stand-in-server.ts      stand-in for the server, only for npm run dev
e2e/                        browser tests
```

## Server

- `openapi.json` describes both requests. It is a draft of the app side: nobody at the server has confirmed it. The types in `src/api/`
  are written by hand after it, and change together with it.
- What comes from the server is checked before it is shown. A room without a detail, such as its floor, is shown without it. An
  answer that cannot be used at all counts as a failure.
- The app is delivered from the same address as the server, so requests use relative paths.
- The app sends no name: the server knows the person by their sign-in in the company network, which can expire. Then it answers 401 or 403, and only a
  new load of the page leads to the sign-in. It may have booked before, so such an answer to a booking is no "no".
- A booking is never sent again automatically, because the first one may have arrived.
- What must not be lost with a reload is kept for the browser tab (`sessionStorage`): the confirmed bookings and which sign is open, a booking
  that has no certain answer yet, earlier ones without a certain answer, and an answer that came while the connection was gone. Each is
  forgotten when its booking is over, or would be. Not in `history.state`, as before: a way over a sign-in page loses that.

## Trying it without the server

`npm run dev` starts the app with a stand-in that answers the two requests with made-up rooms.

- It is one file, `dev/stand-in-server.ts`, and a Vite plugin that Vite loads only for the development server. Nothing in `src/`
  knows of it, and a test makes sure that nothing of it is in the build.
- The address chooses the case, for example `http://localhost:5173/?case=taken` for "somebody else was faster". Without `case`, all
  goes well. The start of `npm run dev` prints all addresses.
- The stand-in reads the case from the `Referer` header of the request, so the app does not have to pass it on.
- With `API_URL` set to the address of the real server, Vite passes the requests on to it and the stand-in is off.

## Tests

- Vitest for the reducer, for what is kept, and for `src/api/`, in `*.test.ts` files next to the code.
- Playwright in `e2e/`, for what people see and do, on a phone (390 x 664 pixels) and on a laptop (1280 x 800). Tests about one window set its
  size themselves. Each acceptance criterion has a test with its tag. The other tests, about what happens in between, have none. The tests run
  against the built app and give the answers of the server themselves, so they do not depend on the stand-in. The stand-in has its own short
  test: each address leads to its state.
- axe-core in the browser tests for accessibility. The target is WCAG 2.2 AA.
- The tests run in Chromium only. The app is meant for the current Safari on iPhone and Chrome on Android, then for current desktop
  browsers. Nobody has tested it in Safari or Firefox by a script.

## Not decided here

The address and the web server on which the app will run. There is no build server (CI) yet: whoever changes something runs the tests.
