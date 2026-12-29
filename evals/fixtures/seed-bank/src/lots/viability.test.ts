import { expect, test } from 'vitest';
import { describeViability, shareOf } from './viability.ts';

test('a share below 60 is too low, and 60 is not', () => {
  expect(describeViability(59)).toEqual({ text: '59%, too low', tone: 'danger' });
  expect(describeViability(60)).toEqual({ text: '60%', tone: 'good' });
});

test('a lot without a test says so', () => {
  expect(describeViability(null).text).toBe('Not tested');
});

test('a share is a whole number', () => {
  expect(shareOf(37, 50)).toBe(74);
  expect(shareOf(1, 3)).toBe(33);
});
