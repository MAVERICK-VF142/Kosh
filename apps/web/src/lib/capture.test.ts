import { accountSchema, emptyBooks, groupSchema, newId, type AccountKind, type Books, type Group, type ReadPayment } from '@kosh/core';
import { expect, it } from 'vitest';
import { isBank, planFor, takeText } from './capture';

const [hdfc, sbi, aman] = [newId(), newId(), newId()];
const account = (name: string, kind: AccountKind, digits: string | null = null) =>
  accountSchema.parse({ name, kind, digits, note: 500, openingPaise: 0, openingOn: '2026-01-01', limitPaise: null, statementDay: null, dueDay: null, archived: false });
const books = (groups: [string, Group][] = []): Books => ({
  ...emptyBooks(),
  accounts: new Map([[hdfc, account('HDFC', 'bank', '4821')], [sbi, account('SBI', 'bank', '9012')], [aman, account('Aman Verma', 'person')]]),
  groups: new Map(groups),
});
const p = (more: Partial<ReadPayment> = {}): ReadPayment => ({
  direction: 'out', paise: 50000, amountSure: true, amountOr: null, payee: 'Shop', upiId: null, note: '', on: '2026-12-30', at: null, refs: ['636412345678'], digits: '4821', bank: null, toDigits: null, pending: false, ...more,
});
const spent = groupSchema.parse({ on: '2026-12-30', at: null, payee: 'Shop', note: '', status: 'posted', refs: ['636412345678'], refundOf: null, lines: [{ from: hdfc, to: null, paise: 50000, category: 'rent', adjustment: false }] });

it('picks the account by its digits, or leaves it to the person', () => {
  expect(planFor(books(), p(), '2026-12-31')).toMatchObject({ start: { type: 'out', account: hdfc, paise: 50000, on: '2026-12-30' } });
  expect(planFor(books(), p({ digits: '7777' }), '2026-12-31')).toMatchObject({ start: { account: '' } });
  expect(planFor(books(), p({ digits: null, on: null }), '2026-12-31')).toMatchObject({ start: { account: '', on: '2026-12-31' } });
});
it('with one bank account there is nothing to ask, unless the digits are another account\'s', () => {
  const one = (digits: string | null) => ({ ...books(), accounts: new Map([[hdfc, account('HDFC', 'bank', digits)]]) });
  expect([null, '4821', '9999'].map((d) => planFor(one(d), p(), '2026-12-31'))).toMatchObject([{ start: { account: hdfc } }, { start: { account: hdfc } }, { start: { account: '' } }]);
});
it('picks the account by the bank a receipt names, or asks', () => {
  const named = (bank: string) => planFor(books(), p({ digits: null, bank }), '2026-12-31');
  expect([named('State Bank of India'), named('HDFC Bank'), named('UCO Bank')]).toMatchObject([{ start: { account: sbi } }, { start: { account: hdfc } }, { start: { account: '' } }]);
  const one = { ...books(), accounts: new Map([[hdfc, account('HDFC', 'bank')]]) };
  expect(planFor(one, p({ digits: null, bank: 'UCO Bank' }), '2026-12-31')).toMatchObject({ start: { account: '' } });
  expect([isBank('BoB joint', 'Bank of Baroda'), isBank('Union savings', 'Union Bank of India'), isBank('Indian', 'Indian Overseas Bank'), isBank('Bank', 'Bank of India')]).toEqual([true, true, false, false]);
});
it('takes the note, and what it was for from it', () => {
  expect(planFor(books(), p({ payee: 'Meena', note: 'chicken roll' }), '2026-12-31')).toMatchObject({ start: { note: 'chicken roll', category: 'food' } });
  expect(planFor(books(), p({ payee: 'Shop Ltd', upiId: 'jiomobility@okaxis' }), '2026-12-31')).toMatchObject({ start: { category: 'bills' } });
});
it('money moved to your own account is a move', () => {
  expect(planFor(books(), p({ digits: null, bank: 'HDFC Bank', toDigits: '9012', payee: '' }), '2026-12-31')).toMatchObject({ start: { type: 'move', account: hdfc, to: sbi } });
  expect(planFor(books(), p({ digits: null, toDigits: '7777', payee: '' }), '2026-12-31')).toMatchObject({ start: { type: 'move', to: '' } });
});
it('remembers the category, and knows people', () => {
  expect(planFor(books([['g', spent]]), p({ refs: [], payee: 'SHOP' }), '2026-12-31')).toMatchObject({ start: { category: 'rent' } });
  expect(planFor(books(), p({ payee: 'AMAN VERMA' }), '2026-12-31')).toMatchObject({ start: { type: 'move', account: hdfc, to: aman } });
  expect(planFor(books(), p({ payee: 'Aman Verma', direction: 'in' }), '2026-12-31')).toMatchObject({ start: { type: 'move', account: aman, to: hdfc } });
});
it('shared twice is saved once; the other half of a transfer joins the first', () => {
  const b = books([['g', spent]]);
  expect(planFor(b, p(), '2026-12-31')).toEqual({ already: 'g' });
  expect(planFor(b, p({ direction: 'in', digits: '9012' }), '2026-12-31')).toMatchObject({ join: 'g', start: { type: 'move', account: hdfc, to: sbi } });
  expect(planFor(b, p({ direction: 'in' }), '2026-12-31')).toEqual({ already: 'g' });
});
it('keeps no code, request or failed payment', () => {
  for (const t of ['482913 is your OTP for Rs 500', 'Aman has requested ₹500', 'Payment failed\n₹500\nPaid to\nAman', 'hello']) expect(takeText(t)).toHaveProperty('say');
  expect([takeText('482913 is your OTP for Rs 500'), takeText('hello')]).toMatchObject([{ secret: true }, { secret: false }]);
});
