/** A job is overdue from the day after its date. Both are ISO dates. */
export const isOverdue = (due: string, today: string) => due < today;

/** The date of today as an ISO date, at the place of the person. */
export function todayIso(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
