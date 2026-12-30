import { expect, it } from 'vitest';
import { emptyBooks, type Books } from './books';
import type { Account, Group, Repeat } from './records';
import { safeToSpend } from './safe';

const account = (kind: Account['kind'], openingPaise: number, more: Partial<Account> = {}): Account => ({ name: kind, kind, digits: null, note: 500, openingPaise, openingOn: '2026-12-01', limitPaise: null, statementDay: null, dueDay: null, archived: false, ...more });
const line = (from: string | null, to: string | null, paise: number, category: string | null) => ({ from, to, paise, category, adjustment: false });
const repeat = (nextOn: string, l: ReturnType<typeof line>, every: Repeat['every'] = 'month'): Repeat => ({ every, day: Number(nextOn.slice(8)), nextOn, payee: '', note: '', lines: [l] });
const books = (repeats: [string, Repeat][], more: Partial<Books> = {}): Books => ({
  ...emptyBooks(),
  accounts: new Map([['b', account('bank', 1000_00)], ['h', account('cash', 100_00)], ['c', account('card', -300_00)], ['f', account('asset', 9999_00)], ['p', account('person', 50_00)]]),
  repeats: new Map(repeats),
  ...more,
});

it('is what you have, less what you owe on cards', () => {
  expect(safeToSpend(books([]), '2026-12-10')).toMatchObject({ until: '2026-12-31', payday: false, have: 1100_00, cards: 300_00, left: 800_00 });
});

it('keeps what is due before the next salary, late ones too, each time it comes', () => {
  const s = safeToSpend(
    books([
      ['salary', repeat('2027-01-01', line(null, 'b', 5000_00, 'salary'))],
      ['late', repeat('2026-12-05', line('b', null, 100_00, 'bills'))],
      ['weekly', repeat('2026-12-20', line('b', null, 10_00, 'fun'), 'week')], // 20, 27
      ['rent', repeat('2027-01-01', line('b', null, 400_00, 'rent'))], // paid from the salary
    ]),
    '2026-12-10',
  );
  expect(s).toMatchObject({ until: '2027-01-01', payday: true });
  expect(s.due.map((d) => [d.id, d.times, d.paise])).toEqual([['late', 1, 100_00], ['weekly', 2, 20_00]]);
  expect(s.left).toBe(1100_00 - 300_00 - 120_00);
});

it("doesn't count a card payment twice, or money only moved between your own accounts", () => {
  const s = safeToSpend(books([['bill', repeat('2026-12-15', line('b', 'c', 300_00, null))], ['atm', repeat('2026-12-15', line('b', 'h', 50_00, null))], ['sip', repeat('2026-12-15', line('b', 'f', 200_00, null))]]), '2026-12-10');
  expect(s.due.map((d) => d.id)).toEqual(['sip']);
});

it('counts a pending payment as gone, but not money still to come', () => {
  const pending = (l: ReturnType<typeof line>): Group => ({ on: '2026-12-09', at: null, payee: '', note: '', status: 'pending', refs: [], refundOf: null, lines: [l] });
  const groups = new Map([['x', pending(line('b', null, 70_00, 'food'))], ['y', pending(line(null, 'b', 500_00, 'salary'))]]);
  expect(safeToSpend(books([], { groups }), '2026-12-10').have).toBe(1030_00);
});

it('looks past a salary that is late', () => {
  expect(safeToSpend(books([['salary', repeat('2026-12-01', line(null, 'b', 5000_00, 'salary'))]]), '2026-12-10').until).toBe('2027-01-01');
});
