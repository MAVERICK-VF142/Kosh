import { expect, it } from 'vitest';
import { missing, fromGroup, toLines, type Form } from './form';

const base: Form = { type: 'out', paise: 120_000, account: 'card', to: '', category: 'food', shares: [], charge: { paise: 0, category: 'fees' }, on: '2026-12-30', payee: 'Dinner', note: '', pending: false };
const people = new Set(['aman', 'riya']);
const reopened = (f: Form) =>
  fromGroup({ on: f.on, at: null, payee: f.payee, note: f.note, status: f.pending ? 'pending' : 'posted', refs: [], refundOf: null, lines: toLines(f) }, (id) => people.has(id));

it.each<[string, Partial<Form>]>([
  ['spending', {}],
  ['a split', { shares: [{ person: 'aman', paise: 40_000 }, { person: 'riya', paise: 40_000 }] }],
  ['paid only for others', { category: '', shares: [{ person: 'aman', paise: 60_000 }, { person: 'riya', paise: 60_000 }] }],
  ['a friend paid for me', { account: 'aman' }],
  ['money in', { type: 'in', category: 'salary' }],
  ['a move', { type: 'move', category: '', to: 'cash' }],
  ['an EMI', { type: 'move', category: '', to: 'loan', charge: { paise: 25_000, category: 'interest' } }],
  ['lending, still pending', { type: 'move', category: '', to: 'aman', pending: true }],
])('opens %s again exactly as it was entered', (_, change) => {
  const f = { ...base, ...change };
  expect(reopened(f)).toEqual(f);
});

it('keeps the total when split, and says what is missing', () => {
  expect(toLines({ ...base, shares: [{ person: 'aman', paise: 40_001 }] }).map((l) => l.paise)).toEqual([79_999, 40_001]);
  const says = (c: Partial<Form>, text: string) => expect(() => toLines({ ...base, ...c })).toThrow(text);
  says({ paise: 0 }, 'above zero');
  says({ account: '' }, 'account');
  says({ category: '' }, 'what this was for');
  says({ on: '' }, 'day');
  expect(Object.keys(missing({ ...base, paise: 0, account: '', category: '' }))).toEqual(['amount', 'account', 'category']);
  expect(missing(base)).toEqual({});
  says({ shares: [{ person: 'aman', paise: 200_000 }] }, 'more than');
  says({ shares: [{ person: 'aman', paise: 1 }, { person: 'aman', paise: 1 }] }, 'one part');
  says({ type: 'move', to: 'card' }, 'different');
});
