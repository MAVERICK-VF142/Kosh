import { MAX_PAISE, type Day, type Group, type Line } from '@kosh/core';

/** What the add page asks. Every payment it can make, it can also open again. */
export interface Form {
  type: 'out' | 'in' | 'move';
  paise: number;
  account: string;
  /** Only for money moved. */
  to: string;
  category: string;
  /** People's parts of something you paid for. The rest is yours. */
  shares: { person: string; paise: number }[];
  /** A fee or interest on top of money moved. */
  charge: { paise: number; category: string };
  on: Day;
  payee: string;
  note: string;
  pending: boolean;
}
export type FormStart = Partial<Form>;

const line = (l: Partial<Line> & { paise: number }): Line => ({ from: null, to: null, category: null, adjustment: false, ...l });

export type Place = 'amount' | 'category' | 'account' | 'to' | 'shares' | 'on';
/** Everything that stops this from being saved, by where it is on the page. */
export function missing(f: Form): Partial<Record<Place, string>> {
  const out: Partial<Record<Place, string>> = {};
  if (!(f.paise > 0)) out.amount = 'Type how much it was. It must be above zero.';
  else if (f.paise > MAX_PAISE) out.amount = 'That amount is too large.';
  if (!f.account) out.account = f.type === 'in' ? 'Choose the account the money came into.' : 'Choose the account it was paid from.';
  if (!f.on) out.on = 'Choose the day it happened.';
  if (f.type === 'move') {
    if (!f.to) out.to = 'Choose where the money went.';
    else if (f.to === f.account) out.to = 'Choose two different accounts.';
    return out;
  }
  const shares = f.type === 'out' ? f.shares.filter((s) => s.paise > 0) : [];
  const mine = f.paise - shares.reduce((sum, s) => sum + s.paise, 0);
  if (shares.some((s) => !s.person)) out.shares = 'Choose who each part is for.';
  else if (new Set(shares.map((s) => s.person)).size !== shares.length) out.shares = 'Each person can have one part.';
  else if (shares.some((s) => s.person === f.account)) out.shares = "The person who paid can't also have a part.";
  else if (mine < 0 && f.paise > 0) out.shares = 'The parts add up to more than what was paid.';
  if (!f.category && (mine > 0 || !shares.length)) out.category = f.type === 'in' ? 'Tap what kind of money this is, like Salary.' : 'Tap what this was for, like Food and drink.';
  return out;
}

export function toLines(f: Form): Line[] {
  const [problem] = Object.values(missing(f));
  if (problem) throw new Error(problem);
  if (f.type === 'move') {
    const moved = line({ from: f.account, to: f.to, paise: f.paise });
    return f.charge.paise ? [moved, line({ from: f.account, paise: f.charge.paise, category: f.charge.category })] : [moved];
  }
  if (f.type === 'in') return [line({ to: f.account, paise: f.paise, category: f.category })];
  const shares = f.shares.filter((s) => s.paise > 0);
  const mine = f.paise - shares.reduce((sum, s) => sum + s.paise, 0);
  return [
    ...(mine > 0 ? [line({ from: f.account, paise: mine, category: f.category })] : []),
    ...shares.map((s) => line({ from: f.account, to: s.person, paise: s.paise })),
  ];
}

/** Null for something this page can't show, such as a correction to a balance. */
export function fromGroup(g: Group, isPerson: (id: string) => boolean): Form | null {
  const base = { to: '', category: '', shares: [], charge: { paise: 0, category: 'fees' }, on: g.on, payee: g.payee, note: g.note, pending: g.status === 'pending' };
  const outs = g.lines.filter((l) => l.from && !l.to);
  const ins = g.lines.filter((l) => l.to && !l.from);
  const moves = g.lines.filter((l) => l.from && l.to);
  if (g.lines.some((l) => l.adjustment)) return null;
  if (ins.length) {
    const [l] = ins;
    return g.lines.length === 1 ? { ...base, type: 'in', account: l!.to!, paise: l!.paise, category: l!.category! } : null;
  }
  const from = g.lines[0]!.from!;
  if (outs.length > 1 || g.lines.some((l) => l.from !== from)) return null;
  const out = outs[0];
  const total = g.lines.reduce((sum, l) => sum + l.paise, 0);
  const asSpending = { ...base, type: 'out' as const, account: from, paise: total, category: out?.category ?? '', shares: moves.map((l) => ({ person: l.to!, paise: l.paise })) };
  if (out && moves.every((l) => isPerson(l.to!))) return asSpending;
  if (moves.length === 1) {
    return { ...base, type: 'move', account: from, to: moves[0]!.to!, paise: moves[0]!.paise, charge: { paise: out?.paise ?? 0, category: out?.category ?? 'fees' } };
  }
  return !out && moves.every((l) => isPerson(l.to!)) ? asSpending : null;
}
