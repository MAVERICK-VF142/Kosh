import { describe, expect, it } from 'vitest';
import { formatPaise, parseRupees } from './money';

describe('formatPaise', () => {
  it.each([
    [0, '₹0'],
    [24950, '₹249.50'],
    [5, '₹0.05'],
    [10000000, '₹1,00,000'],
    [-80000, '−₹800'],
  ])('%i → %s', (paise, text) => expect(formatPaise(paise)).toBe(text));

  it('refuses fractions of a paisa', () => expect(() => formatPaise(1.5)).toThrow(RangeError));
});

describe('parseRupees', () => {
  it.each([
    ['249.50', 24950],
    ['₹1,00,000.5', 10000050],
    ['Rs. 1,000', 100000],
    ['INR 19.99', 1999],
    ['1234567', 123456700],
  ])('%s → %i', (text, paise) => expect(parseRupees(text)).toBe(paise));

  it.each(['', 'abc', '1.234', '-5', '1,2', '12,34', '9'.repeat(20)])('refuses "%s"', (text) =>
    expect(parseRupees(text)).toBeNull(),
  );
});
