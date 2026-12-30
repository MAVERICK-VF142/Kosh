import { addDays, categoryOf, dayOf, type AccountKind, type Books, type Day, type Group } from '@kosh/core';

export const today = () => dayOf(Date.now());
const short = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const long = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const at = (day: Day) => Date.parse(`${day}T00:00:00Z`);

export function dayName(day: Day): string {
  const now = today();
  if (day === now) return 'Today';
  if (day === addDays(now, -1)) return 'Yesterday';
  return (day.slice(0, 4) === now.slice(0, 4) ? short : long).format(at(day));
}
/** The date itself, for the middle of a sentence. */
export const plainDay = (day: Day) => (day.slice(0, 4) === today().slice(0, 4) ? short : long).format(at(day));
export const monthName = (m: string) => (m.slice(0, 4) === today().slice(0, 4) ? month : monthYear).format(at(`${m}-01`));

export const kindNames: Record<AccountKind, string> = { bank: 'Bank account', card: 'Credit card', cash: 'Cash', wallet: 'Wallet or UPI Lite', person: 'Person', loan: 'Loan', asset: 'Investment' };

/** One line about a payment: what to call it, and what happened. */
export function describe(g: Group, books: Books) {
  const name = (id: string | null) => (id ? (books.accounts.get(id)?.name ?? 'Unknown account') : '');
  const person = (id: string | null) => (id ? books.accounts.get(id)?.kind === 'person' : false);
  const first = g.lines[0]!;
  const own = g.lines.filter((l) => !(l.from && l.to));
  const category = own.find((l) => l.category)?.category;
  const label = category ? (categoryOf(books, category)?.name ?? 'Other') : '';
  const net = own.reduce((sum, l) => sum + (l.to ? l.paise : -l.paise), 0);
  const total = g.lines.reduce((sum, l) => sum + l.paise, 0);
  if (first.adjustment) return { title: g.payee || 'Balance correction', detail: name(first.from ?? first.to), paise: net, kind: 'fix' as const };
  const moved = g.lines.filter((l) => l.from && l.to);
  if (moved.length && !moved.every((l) => person(l.to) && own.length)) {
    const [m] = moved;
    const lent = person(m!.to) && !person(m!.from);
    const back = person(m!.from) && !person(m!.to);
    const others = moved.map((l) => name(l.to)).join(', ');
    return {
      title: g.payee || (lent ? `Given to ${others}` : back ? `Received from ${name(m!.from)}` : `${name(m!.from)} to ${others}`),
      detail: lent ? `From ${name(m!.from)}` : back ? `Into ${name(m!.to)}` : own.length ? `Moved, with ${label.toLowerCase()}` : 'Moved',
      paise: total,
      kind: 'move' as const,
    };
  }
  const split = moved.length ? `Split with ${moved.map((l) => name(l.to)).join(', ')}. ` : '';
  return { title: g.payee || label, detail: `${split}${g.payee ? `${label}, ` : ''}${name(first.from ?? first.to)}`, paise: net, kind: net > 0 ? ('in' as const) : ('out' as const) };
}

export function sorted(books: Books): [string, Group][] {
  return [...books.groups].sort(([ia, a], [ib, b]) => (a.on === b.on ? ((b.at ?? 0) - (a.at ?? 0) || (ia < ib ? 1 : -1)) : a.on < b.on ? 1 : -1));
}
