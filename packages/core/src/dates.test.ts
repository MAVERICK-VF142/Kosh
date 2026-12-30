import { expect, it } from 'vitest';
import { addDays, dayInMonth, dayOf, monthRange, shiftMonth } from './dates';
import { newId } from './ids';

it('uses Indian days and real month ends', () => {
  expect(dayOf(Date.UTC(2026, 11, 31, 18, 29))).toBe('2026-12-31');
  expect(dayOf(Date.UTC(2026, 11, 31, 18, 30))).toBe('2027-01-01');
  expect([dayInMonth(2027, 2, 31), dayInMonth(2028, 2, 31), dayInMonth(2027, 13, 5), dayInMonth(2027, 0, 31)]).toEqual(['2027-02-28', '2028-02-29', '2028-01-05', '2026-12-31']);
  expect([addDays('2026-12-31', 1), shiftMonth('2027-01', -1), monthRange('2027-04').to]).toEqual(['2027-01-01', '2026-12', '2027-04-30']);
});
it('makes ids that sort by time', () => {
  const made = [1, 2, 3].map((n) => newId(Date.UTC(2026, 0, n)));
  expect([...made].sort()).toEqual(made);
  expect(made[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
