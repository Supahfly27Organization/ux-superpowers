import { expect, test } from 'vitest';
import { isOverdue, todayIso } from './due.ts';

test('a job is overdue from the day after its date', () => {
  expect(isOverdue('2026-05-04', '2026-05-04')).toBe(false);
  expect(isOverdue('2026-05-04', '2026-05-05')).toBe(true);
});

test('today is an ISO date', () => {
  expect(todayIso(new Date(2026, 4, 4))).toBe('2026-05-04');
});
