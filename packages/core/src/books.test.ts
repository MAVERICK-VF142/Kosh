import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accountProblem, balances, cardBill, checkpointGaps, disturbs, emptyBooks, findTwin, groupProblem, netWorth, pending, refundedSoFar, report, splitEvenly, type Books,
} from './books';
import { newId } from './ids';
import { accountSchema, groupSchema, type Account, type AccountKind, type Group, type Line } from './records';

const ids = Object.fromEntries(['hdfc', 'sbi', 'card', 'cash', 'lite', 'aman', 'riya', 'loan', 'fund'].map((k) => [k, newId()])) as Record<string, string>;
const { hdfc, sbi, card, cash, lite, aman, riya, loan, fund } = ids as Record<string, string> & { hdfc: string };
const account = (name: string, kind: AccountKind, openingPaise = 0, more: Partial<Account> = {}): Account =>
  accountSchema.parse({ name, kind, digits: null, note: 500, openingPaise, openingOn: '2026-01-01', limitPaise: null, statementDay: null, dueDay: null, archived: false, ...more });
const start = (): Books & { groups: Map<string, Group> } => ({
  ...emptyBooks(),
  accounts: new Map([
    [hdfc, account('HDFC', 'bank', 10_000_000)], [sbi!, account('SBI', 'bank')], [card!, account('Card', 'card', 0, { statementDay: 31, dueDay: 18 })],
    [cash!, account('Cash', 'cash', 50_000)], [lite!, account('UPI Lite', 'wallet')], [aman!, account('Aman', 'person')], [riya!, account('Riya', 'person')],
    [loan!, account('Home loan', 'loan', -100_000_000)], [fund!, account('Fund', 'asset')],
  ]),
  groups: new Map(),
  checkpoints: new Map(),
  savedCards: new Map(),
  repeats: new Map(),
  budgets: new Map(),
});
type L = [from: string | null, to: string | null, rupees: number, category?: string | null];
const line = ([from, to, rupees, category]: L): Line => ({ from, to, paise: rupees * 100, category: category ?? null, adjustment: !(from && to) && !category });
const group = (lines: L[], more: Partial<Group> = {}): Group =>
  groupSchema.parse({ on: '2026-03-10', at: null, payee: '', note: '', status: 'posted', refs: [], refundOf: null, lines: lines.map(line), ...more });
const put = (b: { groups: Map<string, Group> }, g: Group) => {
  const id = newId();
  b.groups.set(id, g);
  return id;
};
const month = (b: Books) => report(b, '2026-03-01', '2026-03-31');

describe('every kind of payment, from docs/research/FINANCIAL-ENGINE-AUDIT.md', () => {
  it.each<[string, L[], spend: number, income: number, net: number]>([
    ['groceries by UPI', [[hdfc, null, 500, 'groceries']], 500, 0, -500],
    ['groceries by RuPay card on UPI', [[card!, null, 500, 'groceries']], 500, 0, -500],
    ['salary', [[null, hdfc, 50_000, 'salary']], 0, 50_000, 50_000],
    ['own transfer', [[hdfc, sbi!, 5000]], 0, 0, 0],
    ['ATM with a fee', [[hdfc, cash!, 2000], [hdfc, null, 20, 'fees']], 20, 0, -20],
    ['UPI Lite top-up', [[hdfc, lite!, 500]], 0, 0, 0],
    ['tea by UPI Lite', [[lite!, null, 20, 'food']], 20, 0, -20],
    ['card bill', [[hdfc, card!, 8000]], 0, 0, 0],
    ['card late fee', [[card!, null, 590, 'fees']], 590, 0, -590],
    ['refund to card', [[null, card!, 1000, 'shopping']], -1000, 0, 1000],
    ['dinner for three', [[card!, null, 400, 'food'], [card!, aman!, 400], [card!, riya!, 400]], 400, 0, -400],
    ['Aman repays', [[aman!, hdfc, 400]], 0, 0, 0],
    ['Riya paid my lunch', [[riya!, null, 150, 'food']], 150, 0, -150],
    ['I borrow from Riya', [[riya!, hdfc, 3000]], 0, 0, 0],
    ['written off', [[aman!, null, 400, 'written-off']], 400, 0, -400],
    ['Riya forgives what I owe', [[null, riya!, 150, 'gift-received']], 0, 150, 150],
    ['EMI', [[hdfc, loan!, 7500], [hdfc, null, 2500, 'interest']], 2500, 0, -2500],
    ['SIP', [[hdfc, fund!, 5000]], 0, 0, 0],
    ['cash is short', [[cash!, null, 300]], 0, 0, -300],
  ])('%s', (_, lines, spend, income, net) => {
    const b = start();
    const before = netWorth(b);
    put(b, group(lines));
    const r = month(b);
    expect({ spend: r.spending, income: r.income, net: netWorth(b) - before }).toEqual({ spend: spend * 100, income: income * 100, net: net * 100 });
  });

  it('pending and void payments change no balance; a returned one cancels out', () => {
    const b = start();
    put(b, group([[hdfc, null, 500, 'food']], { status: 'pending' }));
    put(b, group([[hdfc, null, 700, 'food']], { status: 'void' }));
    expect([balances(b).get(hdfc), pending(b).get(hdfc), month(b).spending]).toEqual([10_000_000, -50_000, 0]);
    const paid = put(b, group([[hdfc, null, 500, 'food']]));
    put(b, group([[null, hdfc, 500, 'food']], { refundOf: paid }));
    expect([balances(b).get(hdfc), month(b).spending, refundedSoFar(b, paid)]).toEqual([10_000_000, 0, 50_000]);
  });
});

describe('what is refused', () => {
  const bad = (l: Partial<Line>, more: object = {}) => groupSchema.safeParse({ ...group([[hdfc, null, 1, 'food']]), lines: [{ ...line([hdfc, null, 1, 'food']), ...l }], ...more }).success;
  it.each<[string, Partial<Line>]>([
    ['zero', { paise: 0 }], ['less than zero', { paise: -100 }], ['half a paisa', { paise: 1.5 }], ['over ₹100 crore', { paise: 1e11 + 1 }], ['no account', { from: null }],
    ['the same account twice', { to: hdfc, category: null }], ['a transfer with a category', { to: sbi! }], ['spending without a category', { category: null }],
    ['an adjustment with a category', { adjustment: true }],
  ])('%s', (_, l) => expect(bad(l)).toBe(false));
  it('no lines, or a day that does not exist', () => {
    expect(groupSchema.safeParse({ ...group([[hdfc, null, 1, 'food']]), lines: [] }).success).toBe(false);
    expect([bad({}, { on: '2026-02-30' }), bad({}, { on: '2028-02-29' })]).toEqual([false, true]);
  });
  it('payments before an account starts, or using something that is gone', () => {
    const b = start();
    expect(groupProblem(group([[hdfc, null, 1, 'food']], { on: '2025-12-31' }), b)).toContain('HDFC starts on');
    expect(groupProblem(group([[newId(), null, 1, 'food']]), b)).toContain('account');
    expect(groupProblem(group([[hdfc, null, 1, 'toString']]), b)).toContain('category');
    expect(groupProblem(group([[null, hdfc, 1, 'food']], { refundOf: newId() }), b)).toContain('refund');
    expect(groupProblem(group([[hdfc, null, 1, 'food']], { on: '2026-01-01' }), b)).toBeNull();
    put(b, group([[hdfc, null, 1, 'food']]));
    expect(accountProblem(hdfc, account('HDFC', 'bank', 0, { openingOn: '2026-04-01' }), b)).toContain('2026-03-10');
  });
});

describe('matching the bank', () => {
  it('notices a change to a settled day, but not to its note, category or a later day', () => {
    const b = start();
    const old = group([[hdfc, null, 500, 'food']]);
    const id = put(b, old);
    const books: Books = { ...b, checkpoints: new Map([['c', { account: hdfc, on: '2026-03-31', bankPaise: 9_950_000 }]]) };
    expect(checkpointGaps(books).get('c')).toBe(0);
    expect(disturbs(books, old, group([[hdfc, null, 500, 'travel']], { note: 'taxi' }))).toHaveLength(0);
    expect(disturbs(books, null, group([[hdfc, null, 9, 'food']], { on: '2026-04-01' }))).toHaveLength(0);
    expect(disturbs(books, old, null)).toHaveLength(1);
    expect(disturbs(books, old, group([[hdfc, null, 500, 'food']], { on: '2026-04-01' }))).toHaveLength(1);
    b.groups.delete(id);
    expect(checkpointGaps(books).get('c')).toBe(50_000);
  });
});

describe('card bills', () => {
  it('closes on the last day of a short month and falls as it is paid', () => {
    const b = start();
    put(b, group([[card!, null, 1000, 'food']], { on: '2026-02-28' }));
    put(b, group([[card!, null, 300, 'food']], { on: '2026-03-01' }));
    expect(cardBill(b, card!, '2026-03-05')).toEqual({ statementOn: '2026-02-28', dueOn: '2026-03-18', duePaise: 100_000 });
    put(b, group([[hdfc, card!, 600]], { on: '2026-03-06' }));
    expect(cardBill(b, card!, '2026-03-07')!.duePaise).toBe(40_000);
    put(b, group([[hdfc, card!, 900]], { on: '2026-03-08' }));
    expect(cardBill(b, card!, '2026-03-09')!.duePaise).toBe(0);
    expect(cardBill(b, card!, '2026-01-10')!.statementOn).toBe('2025-12-31');
  });
});

describe('duplicates', () => {
  it('is sure about a reference and only asks about a look-alike', () => {
    const b = start();
    const at = Date.UTC(2026, 2, 10, 6);
    const tea = put(b, group([[cash!, null, 20, 'food']], { at }));
    const upi = put(b, group([[hdfc, null, 99, 'food']], { refs: ['612345678901'] }));
    expect(findTwin(b, group([[sbi!, null, 1, 'food']], { refs: ['612345678901'], on: '2026-05-05' }))).toEqual({ id: upi, sure: true });
    expect(findTwin(b, group([[cash!, null, 20, 'travel']], { at: at + 5 * 60_000 }))).toEqual({ id: tea, sure: false });
    expect(findTwin(b, group([[cash!, null, 20, 'food']], { at: at + 60 * 60_000 }))).toBeNull();
    expect(findTwin(b, group([[hdfc, null, 99, 'food']], { refs: ['699999999999'] }))).toBeNull();
    expect(findTwin(b, b.groups.get(tea)!, tea)).toBeNull();
  });
});

it('splits without losing a paisa', () => {
  expect(splitEvenly(10_000, 3)).toEqual([3334, 3333, 3333]);
  fc.assert(fc.property(fc.integer({ min: 1, max: 1e11 }), fc.integer({ min: 1, max: 30 }), (p, n) => splitEvenly(p, n).reduce((a, b) => a + b) === p));
});

describe('rules that hold for any history', () => {
  const accounts = Object.values(ids);
  const side = fc.constantFrom(...accounts);
  const money = fc.integer({ min: 1, max: 5_000_000 });
  const anyLine: fc.Arbitrary<Line> = fc.oneof(
    fc.record({ from: side, to: fc.constant(null), paise: money, category: fc.constantFrom('food', 'rent', 'salary'), adjustment: fc.constant(false) }),
    fc.record({ from: fc.constant(null), to: side, paise: money, category: fc.constantFrom('food', 'salary', 'cashback'), adjustment: fc.constant(false) }),
    fc.record({ from: side, to: fc.constant(null), paise: money, category: fc.constant(null), adjustment: fc.constant(true) }),
    fc.uniqueArray(side, { minLength: 2, maxLength: 2 }).chain(([from, to]) => fc.record({ from: fc.constant(from!), to: fc.constant(to!), paise: money, category: fc.constant(null), adjustment: fc.constant(false) })),
  );
  const anyGroup = fc.record({
    on: fc.integer({ min: 0, max: 364 }).map((n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10)),
    status: fc.constantFrom('posted' as const, 'posted' as const, 'posted' as const, 'pending' as const, 'void' as const),
    lines: fc.array(anyLine, { minLength: 1, maxLength: 4 }),
  }).map((g) => groupSchema.parse({ ...g, at: null, payee: '', note: '', refs: [], refundOf: null }));

  it('closing − opening = income − spending + adjustments, after every step and for every month', () => {
    fc.assert(
      fc.property(fc.array(anyGroup, { maxLength: 40 }), fc.integer({ min: 1, max: 12 }), (history, m) => {
        const b = start();
        const opening = netWorth(b);
        for (const g of history) {
          put(b, g);
          const r = report(b, '2026-01-01', '2026-12-31');
          if (netWorth(b) - opening !== r.income - r.spending + r.adjustments) return false;
        }
        const mm = String(m).padStart(2, '0');
        const r = report(b, `2026-${mm}-01`, `2026-${mm}-31`);
        const before = m === 1 ? opening : netWorth(b, `2026-${String(m - 1).padStart(2, '0')}-31`);
        return netWorth(b, `2026-${mm}-31`) - before === r.income - r.spending + r.adjustments;
      }),
      { numRuns: 400 },
    );
  });

  it('a transfer never changes net worth, and undoing any payment puts everything back', () => {
    fc.assert(
      fc.property(fc.array(anyGroup, { maxLength: 15 }), anyGroup, (history, g) => {
        const b = start();
        history.forEach((h) => put(b, h));
        const [was, worth] = [balances(b), netWorth(b)];
        const id = put(b, g);
        const onlyMoves = g.lines.every((l) => l.from && l.to);
        if (onlyMoves && netWorth(b) !== worth) return false;
        b.groups.delete(id);
        const now = balances(b);
        return [...was].every(([k, v]) => now.get(k) === v);
      }),
    );
  });
});
