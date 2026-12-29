/** Below this share of sprouted seeds a lot has to be grown again. */
export const LOWEST = 60;

/** The one way in which the app says how well a lot still sprouts. */
export function describeViability(viability: number | null): { text: string; tone: 'neutral' | 'good' | 'danger' } {
  if (viability === null) return { text: 'Not tested', tone: 'neutral' };
  return viability < LOWEST ? { text: `${viability}%, too low`, tone: 'danger' } : { text: `${viability}%`, tone: 'good' };
}

/** The share of sprouted seeds as a whole number. */
export const shareOf = (sprouted: number, sown: number) => Math.round((sprouted / sown) * 100);
