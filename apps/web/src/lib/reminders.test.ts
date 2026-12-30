import { emptyBooks, repeatOf, type Account, type Books, type Group } from '@kosh/core';
import { expect, it } from 'vitest';
import { reminders } from './reminders';

const card: Account = { name: 'ICICI', kind: 'card', digits: null, note: 500, openingPaise: -500_000, openingOn: '2026-12-01', limitPaise: null, statementDay: 20, dueDay: 8, archived: false };
const rent: Group = { on: '2026-12-05', at: null, payee: 'Rent', note: '', status: 'posted', refs: [], refundOf: null, lines: [{ from: 'b', to: null, paise: 1_500_000, category: 'rent', adjustment: false }] };
const books: Books = { ...emptyBooks(), accounts: new Map([['c', card]]), repeats: new Map([['r', repeatOf(rent, 'month')]]) };

it('reminds on the day, and two days before a card bill', () => {
  const list = reminders(books, '2026-12-30');
  expect(list.map((r) => [r.on, r.title, r.page.to])).toEqual([
    ['2027-01-05', 'Rent is due today', '/repeats/$id'],
    ['2027-01-06', 'ICICI bill is due soon', '/accounts/$id'],
  ]);
  expect(JSON.stringify(list)).not.toMatch(/₹|5000|15000/);
});

it('says nothing about what is past, paid or archived', () => {
  expect(reminders(books, '2027-01-07').map((r) => r.title)).toEqual([]);
  expect(reminders({ ...books, repeats: new Map(), accounts: new Map([['c', { ...card, openingPaise: 0 }]]) }, '2026-12-30')).toEqual([]);
  expect(reminders({ ...books, repeats: new Map(), accounts: new Map([['c', { ...card, archived: true }]]) }, '2026-12-30')).toEqual([]);
});
