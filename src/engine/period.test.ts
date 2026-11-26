import { expect, test } from 'vitest';
import { formatDate, parseShortDate, periodRange } from './period';

test('quarter periods are cumulative from 1 January', () => {
  expect(periodRange(2026, 1)).toEqual({ from: '2026-01-01', to: '2026-03-31' });
  expect(periodRange(2026, 2)).toEqual({ from: '2026-01-01', to: '2026-06-30' });
  expect(periodRange(2026, 4)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
});

test('formatDate renders dd.mm.yyyy', () => {
  expect(formatDate('2026-03-05')).toBe('05.03.2026');
});

test('short dates in the journal grid take the document year', () => {
  expect(parseShortDate('03.01.26', 2026)).toBe('2026-01-03');
  expect(parseShortDate('3.1', 2026)).toBe('2026-01-03');
  expect(parseShortDate('15/02', 2026)).toBe('2026-02-15');
  expect(parseShortDate('20.03.2026', 2026)).toBe('2026-03-20');
  expect(parseShortDate('2026-04-01', 2026)).toBe('2026-04-01');
  expect(parseShortDate('31.02', 2026)).toBeNull();
  expect(parseShortDate('abc', 2026)).toBeNull();
});
