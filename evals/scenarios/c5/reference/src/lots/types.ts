/* uxs-evaluation-key-7c1d */
/** `viability` is the share of seeds that sprouted in the last test, from 0 to 100, or null before the first test. */
export type Lot = { id: string; name: string; shelf: string; grams: number; viability: number | null };
export type LotWithTests = Lot & { origin: string; harvested: string; tests: { date: string; sown: number; sprouted: number }[] };
