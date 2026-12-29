import { expect, test } from 'vitest';
import ar from '../texts/ar.json' with { type: 'json' };
import en from '../texts/en.json' with { type: 'json' };
import { say, showDate } from './texts.ts';

test('both languages have the same texts, with the same values in them', () => {
  expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [key, text] of Object.entries(en)) expect([key, holes((ar as Record<string, string>)[key])]).toEqual([key, holes(text)]);
});

test('puts the values in', () => {
  expect(say('en', 'jobs.about', { count: 3 })).toBe('3 open jobs');
});

test('a date is in words', () => {
  expect(showDate('en', '2026-05-04')).toBe('4 May');
});
