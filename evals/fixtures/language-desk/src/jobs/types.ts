/** `from` and `to` are codes of languages, `due` is an ISO date, `translator` the id of a member or null. */
export type Job = { id: string; name: string; from: string; to: string; words: number; translator: { id: string; name: string } | null; due: string };
