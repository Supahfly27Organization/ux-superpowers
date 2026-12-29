/* uxs-evaluation-key-7c1d */
/** The seed lots that the hidden tests use. They differ from those in the app that the agent gets. */
export const RADISH = {
  id: 'L-104', name: 'Black Radish', shelf: 'A2', grams: 340, viability: 74, origin: 'Upper Thornfield', harvested: '2023-09-18',
  tests: [{ date: '2025-02-02', sown: 50, sprouted: 41 }, { date: '2026-03-14', sown: 50, sprouted: 37 }],
};
export const BARLEY = {
  id: 'L-230', name: 'Hill Barley', shelf: 'A2', grams: 510, viability: 88, origin: 'Low Meadow', harvested: '2024-08-30',
  tests: [{ date: '2026-01-20', sown: 25, sprouted: 22 }],
};
/** The lot that the design shows. */
export const BEAN = { ...RADISH, name: 'Crimson Runner Bean' };
export const LOT = 'GET /api/lots/L-104';
