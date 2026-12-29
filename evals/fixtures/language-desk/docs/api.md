# The server

All addresses start with `/api`. A refusal has a status from 400 on and `{ "message": string, "fields"?: { [field]: string } }`. The messages are
in English and meant for developers. Status 403 means that this person may not do it, 409 that somebody changed the thing in the meantime.

| Request | Answer |
|---|---|
| `GET /jobs` | `[{ id, name, from, to, words, translator: { id, name } or null, due }]`, all open jobs |
| `POST /jobs/reassign` with `{ ids: [id], translator: id }` | `{ moved: [id], refused: [{ id, reason }] }`. It moves what it can. `reason` is `language` when the translator does not work in the languages of the job, and `closed` when the job was finished in the meantime |
| `GET /jobs/:id` | The same as in the list, and `{ client, note, files: [{ name, bytes }] }`. `note` can be empty. 404 when there is none |
| `GET /jobs/:id/segments` | `[{ id, source, translation, isApproved }]`, in the order of the text |
| `PUT /jobs/:id/segments/:segment` with `{ translation, isApproved }` | The segment. 409 when somebody else changed it |
| `GET /translators` | `[{ id, name, languages: [code] }]`, all of them |
| `GET /members?query=&page=` | `{ rows: [{ id, name, email, languages: [code], isActive }], total, pageSize }`. `query` looks in name and address. The first page is 1. There are about 5,000 members. 403 for people who do not lead the desk |
| `POST /members/invite` with `{ email, languages: [code] }` | `{ id }`. 409 when the address belongs to a member already |

The codes of the languages are `en`, `ar`, `de`, `fr` and `sv`. Dates are ISO dates such as `2026-05-04`.
