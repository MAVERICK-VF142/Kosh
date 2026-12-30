import { categoryOf, report, type Books } from './books';
import { dayInMonth, monthOf, monthRange, shiftMonth, type Day } from './dates';
import type { Group } from './records';

/** Spending, or a refund of it. Not income, a move between accounts, or a corrected balance. */
const spends = (books: Books, l: Group['lines'][number]) => !(l.from && l.to) && !l.adjustment && l.category !== null && categoryOf(books, l.category)?.kind !== 'income';

export interface MonthSpent {
  month: string;
  /** After refunds, and never below zero: a bar can't be. */
  spent: number;
}
/** Spending in the months up to and including `last`, oldest first. For one category, or everything. */
export function monthsSpent(books: Books, last: string, count: number, category?: string): MonthSpent[] {
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(last, i - count + 1);
    const { from, to } = monthRange(month);
    const r = report(books, from, to);
    return { month, spent: Math.max(0, category ? (r.byCategory.get(category) ?? 0) : r.spending) };
  });
}

/** Spending so far on each day of a month, ending on `upTo` when that comes first. */
export function runningSpent(books: Books, month: string, upTo: Day): number[] {
  const { from, to } = monthRange(month);
  if (upTo < from) return [];
  const days = new Array<number>(Number((to < upTo ? to : upTo).slice(8))).fill(0);
  for (const g of books.groups.values()) {
    if (g.status !== 'posted' || monthOf(g.on) !== month || g.on > upTo) continue;
    for (const l of g.lines) if (spends(books, l)) days[Number(g.on.slice(8)) - 1]! += l.from ? l.paise : -l.paise;
  }
  let sum = 0;
  return days.map((d) => (sum += d));
}
export interface Compared {
  category: string;
  spent: number;
  /** The month before, up to the same day. Null when Kosh doesn't know enough of it. */
  before: number | null;
}
export interface Insight {
  spent: number;
  before: number | null;
  /** Most of the difference comes from this one. */
  mostly: string | null;
  categories: Compared[];
}
/**
 * A month against the one before. A month that isn't over is compared with the same number of days,
 * and with nothing if Kosh was only started partway through the month before.
 */
export function insight(books: Books, month: string, today: Day): Insight {
  const { from, to } = monthRange(month);
  const now = report(books, from, to);
  const last = shiftMonth(month, -1);
  const [y, m] = last.split('-').map(Number) as [number, number];
  const same = month === monthOf(today) ? dayInMonth(y, m, Number(today.slice(8))) : monthRange(last).to;
  let first = '9999';
  for (const g of books.groups.values()) if (g.status === 'posted' && g.on < first && g.lines.some((l) => spends(books, l))) first = g.on;
  const old = first <= `${last}-07` ? report(books, `${last}-01`, same) : null;

  const expense = (k: string) => categoryOf(books, k)?.kind !== 'income';
  const change = (k: string) => (now.byCategory.get(k) ?? 0) - (old?.byCategory.get(k) ?? 0);
  const diff = old ? now.spending - old.spending : 0;
  const biggest = [...new Set([...now.byCategory.keys(), ...(old?.byCategory.keys() ?? [])])].filter(expense).sort((a, b) => (change(b) - change(a)) * Math.sign(diff))[0];
  return {
    spent: now.spending,
    before: old && old.spending,
    mostly: diff && biggest && Math.abs(change(biggest)) * 2 >= Math.abs(diff) ? biggest : null,
    categories: [...now.byCategory]
      .filter(([k, paise]) => paise > 0 && expense(k))
      .sort(([, a], [, b]) => b - a)
      .map(([category, spent]) => ({ category, spent, before: old && Math.max(0, old.byCategory.get(category) ?? 0) })),
  };
}

/** Who got the most in a month, after refunds. Names that differ only in capitals or spaces are one. */
export function topPayees(books: Books, month: string, count: number): { name: string; spent: number; times: number }[] {
  const all = new Map<string, { name: string; spent: number; times: number }>();
  for (const g of books.groups.values()) {
    if (g.status !== 'posted' || monthOf(g.on) !== month || !g.payee.trim()) continue;
    const spent = g.lines.reduce((sum, l) => sum + (spends(books, l) ? (l.from ? l.paise : -l.paise) : 0), 0);
    if (!spent) continue;
    const key = g.payee.toLowerCase().replace(/\s+/g, ' ').trim();
    const one = all.get(key) ?? { name: g.payee.trim(), spent: 0, times: 0 };
    all.set(key, { ...one, spent: one.spent + spent, times: one.times + (spent > 0 ? 1 : 0) });
  }
  return [...all.values()].filter((p) => p.spent > 0).sort((a, b) => b.spent - a.spent).slice(0, count);
}
