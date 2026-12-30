import { expect, it } from 'vitest';
import { balances, emptyBooks, report, type Books } from './books';
import { familyCopy, shareChanges } from './family';
import { newId } from './ids';
import type { Group, Line } from './records';
import { memoryDisk, Replica } from './replica';

const [me, bank, friend, custom, theirs] = [newId(), newId(), newId(), newId(), newId()];
const line = (l: Partial<Line>): Line => ({ from: bank, to: null, paise: 500_00, category: 'groceries', adjustment: false, ...l });
const paid = (g: Partial<Group> = {}): Group => ({ on: '2026-12-30', at: 5, payee: 'Big Bazaar', note: 'secret', status: 'posted', refs: ['636400000001'], refundOf: null, lines: [line({})], ...g });
const mine: Books = { ...emptyBooks(), categories: new Map([[custom, { name: 'Milk', kind: 'expense', archived: false }]]) };

it('copies what was bought, and nothing private', () => {
  const copy = familyCopy(paid(), me, mine, emptyBooks())!;
  expect(copy).toEqual({ ...paid(), note: '', refs: [], lines: [line({ from: me })] });
  expect(JSON.stringify(copy)).not.toContain(bank);
});

it("leaves out friends' parts, moved money and income", () => {
  expect(familyCopy(paid({ lines: [line({ paise: 200_00 }), line({ to: friend, category: null })] }), me, mine, emptyBooks())!.lines).toEqual([line({ from: me, paise: 200_00 })]);
  expect(familyCopy(paid({ lines: [line({ to: friend, category: null })] }), me, mine, emptyBooks())).toBeNull();
  expect(familyCopy(paid({ lines: [line({ from: null, to: bank, category: 'salary' })] }), me, mine, emptyBooks())).toBeNull();
});

it("uses the family's category of the same name, or Other", () => {
  const g = paid({ lines: [line({ category: custom })] });
  expect(familyCopy(g, me, mine, emptyBooks())!.lines[0]!.category).toBe('other');
  const family: Books = { ...emptyBooks(), categories: new Map([[theirs, { name: 'milk', kind: 'expense', archived: false }]]) };
  expect(familyCopy(g, me, mine, family)!.lines[0]!.category).toBe(theirs);
});

it('makes the family owe the person, less refunds', async () => {
  const family = await Replica.open(memoryDisk(), () => Promise.reject(new Error('offline')));
  const share = (id: string, g: Group | null) => family.commit(shareChanges(id, g && familyCopy(g, me, mine, family.books), { id: me, name: 'Priya' }, family.books));
  const [a, b] = [newId(), newId()];
  await share(a, paid());
  await share(b, paid({ refundOf: a, lines: [line({ from: null, to: bank, paise: 100_00 })] }));
  expect(family.books.groups.get(b)!.refundOf).toBe(a);
  expect(balances(family.books).get(me)).toBe(-400_00);
  expect(report(family.books, '2026-12-01', '2026-12-31').spending).toBe(400_00);
  await share(a, paid({ lines: [line({ paise: 300_00 })] })); // edited: still one payment
  expect(balances(family.books).get(me)).toBe(-200_00);
  await share(a, null);
  await share(a, null);
  expect(family.books.groups.has(a)).toBe(false);
});
