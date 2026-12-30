import { balances, categoryOf, type Books } from './books';
import { dayInMonth, type Day } from './dates';
import type { Repeat } from './records';
import { nextTime } from './repeat';

export interface Safe {
  /** Until the day before the next income, or the end of the month. */
  until: Day;
  /** True when `until` comes from a repeating income. */
  payday: boolean;
  /** In banks, wallets and cash. */
  have: number;
  /** All that is owed on credit cards, billed or not. */
  cards: number;
  /** Repeating payments that leave a bank, wallet or cash by then. */
  due: { id: string; repeat: Repeat; paise: number; times: number }[];
  left: number;
}

/** What can be spent without missing something already known. Pending payments that leave count as gone. */
export function safeToSpend(books: Books, today: Day): Safe {
  const kind = (id: string | null) => (id ? books.accounts.get(id)?.kind : undefined);
  const ready = (id: string | null) => ['bank', 'cash', 'wallet'].includes(kind(id) ?? '');
  const [y, m] = today.split('-').map(Number) as [number, number];

  let until = dayInMonth(y, m, 31);
  let payday = false;
  const incomes = [...books.repeats.values()].filter((r) => r.lines.some((l) => !l.from && ready(l.to) && l.category && categoryOf(books, l.category)?.kind === 'income'));
  // An income that is late hasn't come; the one after it is still the next to count on.
  const next = incomes.map((r) => (r.nextOn > today ? r.nextOn : nextTime(r, r.nextOn))).filter((on) => on > today).sort()[0];
  if (next) [until, payday] = [next, true];

  const now = balances(books);
  let have = 0;
  let cards = 0;
  for (const [id, a] of books.accounts) {
    if (a.archived) continue;
    if (ready(id)) have += now.get(id) ?? 0;
    if (a.kind === 'card') cards += Math.max(0, -(now.get(id) ?? 0));
  }
  for (const g of books.groups.values()) if (g.status === 'pending') for (const l of g.lines) if (ready(l.from) && !ready(l.to)) have -= l.paise;

  const due: Safe['due'] = [];
  for (const [id, repeat] of books.repeats) {
    // Paying a card is already in `cards`.
    const each = repeat.lines.reduce((sum, l) => sum + (ready(l.from) && !ready(l.to) && kind(l.to) !== 'card' ? l.paise : 0), 0);
    let times = 0;
    for (let on = repeat.nextOn; payday ? on < until : on <= until; on = nextTime(repeat, on)) times++;
    if (each && times) due.push({ id, repeat, paise: each * times, times });
  }
  due.sort((a, b) => (a.repeat.nextOn < b.repeat.nextOn ? -1 : 1));
  return { until, payday, have, cards, due, left: have - cards - due.reduce((sum, d) => sum + d.paise, 0) };
}
