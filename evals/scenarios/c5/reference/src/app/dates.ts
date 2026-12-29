/* uxs-evaluation-key-7c1d */
const words = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "2026-03-14" as "14 March 2026". */
export const inWords = (iso: string) => words.format(new Date(`${iso}T00:00:00Z`));
