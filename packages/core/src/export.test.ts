import { expect, it } from 'vitest';
import { emptyBooks } from './books';
import { toCsv, toJson } from './export';
import { accountSchema, groupSchema } from './records';
import { newId } from './ids';

it('exports exact amounts and never a live formula', () => {
  const a = newId();
  const account = accountSchema.parse({ name: '=cmd|bad', kind: 'bank', digits: null, note: 10, openingPaise: 0, openingOn: '2026-01-01', limitPaise: null, statementDay: null, dueDay: null, archived: false });
  const group = groupSchema.parse({ on: '2026-02-01', at: null, payee: 'Joe "J", चाय', note: '-1+2', status: 'posted', refs: [], refundOf: null, lines: [{ from: a, to: null, paise: 24905, category: 'food', adjustment: false }] });
  const books = { ...emptyBooks(), accounts: new Map([[a, account]]), groups: new Map([['g1', group]]) };
  expect(toCsv(books).split('\r\n')[1]).toBe(`2026-02-01,249.05,"'=cmd|bad","","Food and drink","Spending","Joe ""J"", चाय","'-1+2","posted","","g1"`);
  expect(JSON.parse(toJson(books, 0)).payments.g1).toEqual(group);
});
