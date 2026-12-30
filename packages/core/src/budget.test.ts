import { expect, it } from 'vitest';
import { emptyBooks, type Books } from './books';
import { budgetId, budgetsFor } from './budget';
import { z } from 'zod';
import { builtInCategories, type Group } from './records';

const spend = (on: string, paise: number, category: string, back = false): [string, Group] => [
  `${on}${paise}${category}`,
  { on, at: null, payee: '', note: '', status: 'posted', refs: [], refundOf: null, lines: [{ from: back ? null : 'b', to: back ? 'b' : null, paise, category, adjustment: false }] },
];

it('compares the month with the budget, after refunds, fullest first', () => {
  const books: Books = {
    ...emptyBooks(),
    budgets: new Map([['1', { category: 'food', paise: 1000_00 }], ['2', { category: 'fuel', paise: 500_00 }], ['3', { category: 'gone', paise: 1_00 }]]),
    groups: new Map([spend('2026-12-01', 300_00, 'food'), spend('2026-12-31', 100_00, 'food', true), spend('2026-11-30', 900_00, 'food'), spend('2026-12-05', 600_00, 'fuel')]),
  };
  expect(budgetsFor(books, '2026-12').map((b) => [b.category, b.spent])).toEqual([['fuel', 600_00], ['food', 200_00]]);
});

it('gives every category its own lasting id', () => {
  const ids = Object.keys(builtInCategories).map(budgetId);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.every((id) => z.uuid().safeParse(id).success)).toBe(true);
  expect(budgetId('food')).toBe(budgetId('food'));
});
