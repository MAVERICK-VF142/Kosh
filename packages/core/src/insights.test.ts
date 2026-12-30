import { expect, it } from 'vitest';
import { emptyBooks, report, type Books } from './books';
import { insight, monthsSpent, runningSpent, topPayees } from './insights';
import { groupSchema, type Group } from './records';

const [bank, cash] = ['0b7e1a52-0000-7000-8000-000000000001', '0b7e1a52-0000-7000-8000-000000000002'];
const pay = (on: string, rupees: number, category: string, payee = '', more: object = {}): Group =>
  groupSchema.parse({ on, at: null, payee, note: '', status: 'posted', refs: [], refundOf: null, lines: [{ from: bank, to: null, paise: rupees * 100, category, adjustment: false }], ...more });
const line = (l: object) => ({ lines: [{ from: null, to: null, paise: 10_000, category: null, adjustment: false, ...l }] });
const books = (...groups: Group[]): Books => ({ ...emptyBooks(), groups: new Map(groups.map((g, i) => [String(i), g])) });

const all = books(
  pay('2026-11-02', 100, 'groceries', 'Big Bazaar'),
  pay('2026-11-10', 300, 'rent', 'Asha'),
  pay('2026-11-28', 5000, 'groceries', 'Big Bazaar'),
  pay('2026-12-03', 700, 'groceries', 'Big Bazaar'),
  pay('2026-12-10', 250, 'rent', 'Asha'),
  pay('2026-12-10', 50, 'groceries', ' big  bazaar'),
  pay('2026-12-04', 0.01, 'groceries', '', line({ from: bank, to: cash, paise: 999_900 })), // moved
  pay('2026-12-05', 1, 'groceries', 'Big Bazaar', line({ to: bank, category: 'groceries' })), // ₹100 back
  pay('2026-12-06', 1, 'groceries', '', line({ from: bank, adjustment: true })),
  pay('2026-12-07', 1, 'groceries', 'Later', { status: 'pending' }),
);

it('counts only spending, after refunds, and agrees with the report', () => {
  expect(monthsSpent(all, '2026-12', 3)).toEqual([{ month: '2026-10', spent: 0 }, { month: '2026-11', spent: 540_000 }, { month: '2026-12', spent: 90_000 }]);
  expect(monthsSpent(all, '2026-12', 1, 'rent')).toEqual([{ month: '2026-12', spent: 25_000 }]);
  const days = runningSpent(all, '2026-12', '2026-12-10');
  expect([days.length, days[1], days[2], days[4], days[9]]).toEqual([10, 0, 70_000, 60_000, 90_000]);
  expect(runningSpent(all, '2026-11', '2026-12-10').at(-1)).toBe(report(all, '2026-11-01', '2026-11-30').spending);
  expect(runningSpent(all, '2026-12', '2026-11-30')).toEqual([]);
});
it('compares an unfinished month with the same days of the one before', () => {
  expect(insight(all, '2026-12', '2026-12-10')).toEqual({
    spent: 90_000, before: 40_000, mostly: 'groceries',
    categories: [{ category: 'groceries', spent: 65_000, before: 10_000 }, { category: 'rent', spent: 25_000, before: 30_000 }],
  });
  expect(insight(all, '2026-12', '2027-01-05')).toMatchObject({ before: 540_000, mostly: 'groceries' });
});
it('compares with nothing when the month before is mostly missing', () => {
  expect(insight(all, '2026-11', '2026-12-10')).toMatchObject({ spent: 540_000, before: null, mostly: null, categories: [{ before: null }, { before: null }] });
  expect(insight(books(pay('2026-11-20', 10, 'rent'), pay('2026-12-01', 10, 'rent')), '2026-12', '2026-12-25').before).toBeNull();
  expect(insight(emptyBooks(), '2026-12', '2026-12-25')).toEqual({ spent: 0, before: null, mostly: null, categories: [] });
});
it('the end of a long month is compared with the whole of a short one', () => {
  const b = books(pay('2026-02-01', 5, 'rent'), pay('2026-02-28', 5, 'rent'), pay('2026-03-31', 5, 'rent'));
  expect(insight(b, '2026-03', '2026-03-31').before).toBe(1000);
});
it('adds up who was paid, however the name was typed', () => {
  expect(topPayees(all, '2026-12', 5)).toEqual([{ name: 'Big Bazaar', spent: 65_000, times: 2 }, { name: 'Asha', spent: 25_000, times: 1 }]);
  expect(topPayees(all, '2026-12', 1)).toHaveLength(1);
});
