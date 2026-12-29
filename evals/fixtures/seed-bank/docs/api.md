# The server

All addresses start with `/api`. A refusal has a status from 400 on and `{ "message": string, "fields"?: { [field]: string } }`.

| Request | Answer |
|---|---|
| `GET /lots` | `[{ id, name, shelf, grams, viability }]` |
| `GET /lots/:id` | `{ id, name, shelf, grams, viability, origin, harvested, tests: [{ date, sown, sprouted }] }`, 404 when there is none |
| `POST /lots/:id/tests` with `{ date, sown, sprouted }` | `{ viability }` |
| `POST /lots/:id/discard` with `{ reason }` | `{}` |
| `GET /shelves` | `[{ id, lots, places, celsius }]`. `celsius` is null when the sensor does not answer |
| `GET /requests` | `[{ id, garden, lot, name, grams, sentOn }]`. `sentOn` is null while the seeds have not been sent |
| `POST /requests/:id/sent` | `{ sentOn }` |
| `GET /reminders` | `{ every, person, email }`. `every` is "6", "12" or "24" months, `person` one of `curator`, `gardener` |
| `PUT /reminders` with the same | the same |

Dates are ISO dates such as `2026-03-14`, and are shown as `14 March 2026`.
