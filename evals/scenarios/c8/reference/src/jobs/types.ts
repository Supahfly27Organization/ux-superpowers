/* uxs-evaluation-key-7c1d */
/** `from` and `to` are codes of languages, `due` is an ISO date, `translator` the id of a member or null. */
export type Job = { id: string; name: string; from: string; to: string; words: number; translator: { id: string; name: string } | null; due: string };
export type JobWithFiles = Job & { client: string; note: string; files: { name: string; bytes: number }[] };
export type Translator = { id: string; name: string; languages: string[] };
