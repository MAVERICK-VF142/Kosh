import { findTwin, newId, readPayment, rememberedCategory, type Books, type Group, type ReadPayment } from '@kosh/core';
import type { FormStart } from './form';

/** A shared or pasted payment waiting for the person to check it. */
export interface Capture {
  id: string;
  payment: ReadPayment;
}
/** `secret`: a one-time code, which must not even be shown. */
export type Taken = { capture: Capture } | { say: string; secret: boolean };

export function takeText(text: string, now = Date.now()): Taken {
  const r = readPayment(text, now);
  if (r.kind === 'payment') return { capture: { id: newId(now), payment: r.payment } };
  return {
    secret: r.kind === 'otp',
    say: {
      otp: 'That was a one-time code. Kosh threw it away.',
      request: "That's a request for money, not a payment. Share it again once it's paid.",
      failed: 'That payment failed, so there is nothing to save.',
      nothing: "Kosh couldn't find a payment in that. Add it by hand.",
    }[r.kind],
  };
}

export type Plan =
  /** Saved before, by its bank reference. */
  | { already: string }
  /** The other half of a move between your own accounts: make the first half into the whole. */
  | { join: string; start: FormStart }
  | { start: FormStart };

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const mine = ['bank', 'card', 'cash', 'wallet'];

/** "State Bank of India" is an account someone called "SBI" or "State Bank savings". */
export function isBank(account: string, bank: string): boolean {
  const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/gu).filter(Boolean);
  const [name, all] = [words(account), words(bank).filter((w) => !['ltd', 'limited'].includes(w))];
  const own = all.filter((w) => !['bank', 'of', 'the', 'india'].includes(w));
  const short = [all, all.filter((w) => w !== 'of')].map((ws) => ws.map((w) => w[0]).join('')).filter((s) => s.length > 2);
  return short.some((s) => name.includes(s)) || (own.length > 0 && own.every((w) => name.includes(w)));
}

export function planFor(books: Books, p: ReadPayment, today: string): Plan {
  const own = [...books.accounts].filter(([, a]) => mine.includes(a.kind) && !a.archived);
  const withDigits = (d: string | null | undefined) => (d ? own.filter(([, a]) => a.digits && (a.digits.endsWith(d) || d.endsWith(a.digits))) : []);
  const byDigits = withDigits(p.digits);
  const payable = own.filter(([, a]) => a.kind !== 'cash');
  // Never a guess between several: the wrong account is worse than one more tap.
  const fits = payable.filter(([, a]) => (!p.bank || isBank(a.name, p.bank)) && !(p.digits && a.digits));
  const only = fits.length === 1 && (p.bank || payable.length === 1) ? fits[0]![0] : '';
  const account = byDigits.length === 1 ? byDigits[0]![0] : only;

  const on = p.on ?? today;
  const asGroup: Group = { on, at: p.at, payee: '', note: '', status: 'posted', refs: p.refs, refundOf: null, lines: [] };
  const twin = p.refs.length ? findTwin(books, asGroup) : null;
  if (twin?.sure) {
    const before = books.groups.get(twin.id)!;
    const [line] = before.lines;
    const other = before.lines.length === 1 && !(line!.from && line!.to) && !line!.adjustment ? line! : null;
    const opposite = other && (other.from ? p.direction === 'in' : p.direction === 'out');
    const first = other?.from ?? other?.to;
    if (!opposite || !account || account === first) return { already: twin.id };
    const [from, to] = other.from ? [other.from, account] : [account, other.to!];
    return { join: twin.id, start: { type: 'move', account: from, to, paise: p.paise, category: '', on: before.on } };
  }

  const start: FormStart = { paise: p.paise, account, on, payee: p.payee, note: p.note ?? '', pending: p.pending };
  if (p.toDigits) {
    const to = withDigits(p.toDigits);
    return { start: { ...start, type: 'move', payee: '', to: to.length === 1 && to[0]![0] !== account ? to[0]![0] : '' } };
  }
  const name = key(p.payee);
  const person = name && [...books.accounts].find(([, a]) => a.kind === 'person' && key(a.name) === name)?.[0];
  if (person) return { start: { ...start, type: 'move', payee: '', ...(p.direction === 'out' ? { to: person } : { account: person, to: account }) } };
  const kind = p.direction === 'out' ? 'expense' : 'income';
  return { start: { ...start, type: p.direction, category: rememberedCategory(books, p.payee, kind, `${p.upiId ?? ''} ${p.note ?? ''}`) ?? '' } };
}
