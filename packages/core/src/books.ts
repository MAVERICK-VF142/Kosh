import { addDays, dayInMonth, type Day } from './dates';
import { builtInCategories, type Account, type Budget, type Category, type Checkpoint, type Group, type Repeat, type SavedCard } from './records';

/** Everything one person has. Deleted records aren't in it. All answers are worked out from this. */
export interface Books {
  accounts: ReadonlyMap<string, Account>;
  categories: ReadonlyMap<string, Category>;
  groups: ReadonlyMap<string, Group>;
  checkpoints: ReadonlyMap<string, Checkpoint>;
  savedCards: ReadonlyMap<string, SavedCard>;
  repeats: ReadonlyMap<string, Repeat>;
  budgets: ReadonlyMap<string, Budget>;
}
export type Entry<T> = readonly [id: string, value: T];

export const emptyBooks = (): Books => ({ accounts: new Map(), categories: new Map(), groups: new Map(), checkpoints: new Map(), savedCards: new Map(), repeats: new Map(), budgets: new Map() });
export const categoryOf = (books: Pick<Books, 'categories'>, key: string) => books.categories.get(key) ?? (Object.hasOwn(builtInCategories, key) ? builtInCategories[key] : undefined);

/** What a payment does to one account: plus is money in. */
export const effectOn = (g: Group, account: string) => g.lines.reduce((sum, l) => sum + (l.to === account ? l.paise : 0) - (l.from === account ? l.paise : 0), 0);

/** Every account's balance at the end of `upTo`, or now. Only posted payments count. */
export function balances(books: Books, upTo: Day = '9999'): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, a] of books.accounts) out.set(id, a.openingOn <= upTo ? a.openingPaise : 0);
  for (const g of books.groups.values()) {
    if (g.status !== 'posted' || g.on > upTo) continue;
    for (const l of g.lines) {
      if (l.from) out.set(l.from, (out.get(l.from) ?? 0) - l.paise);
      if (l.to) out.set(l.to, (out.get(l.to) ?? 0) + l.paise);
    }
  }
  return out;
}

/** What pending payments would change in each account. */
export function pending(books: Books): Map<string, number> {
  const out = new Map<string, number>();
  for (const g of books.groups.values()) {
    if (g.status !== 'pending') continue;
    for (const l of g.lines) {
      if (l.from) out.set(l.from, (out.get(l.from) ?? 0) - l.paise);
      if (l.to) out.set(l.to, (out.get(l.to) ?? 0) + l.paise);
    }
  }
  return out;
}

export const netWorth = (books: Books, upTo?: Day) => [...balances(books, upTo).values()].reduce((a, b) => a + b, 0);

export interface Report {
  income: number;
  /** After refunds. */
  spending: number;
  adjustments: number;
  /** Paise by category; a refund lowers its category. */
  byCategory: Map<string, number>;
}
export function report(books: Books, from: Day, to: Day): Report {
  const r: Report = { income: 0, spending: 0, adjustments: 0, byCategory: new Map() };
  for (const g of books.groups.values()) {
    if (g.status !== 'posted' || g.on < from || g.on > to) continue;
    for (const l of g.lines) {
      if (l.from && l.to) continue; // only moved
      const gain = l.to ? l.paise : -l.paise;
      if (l.adjustment || !l.category) {
        r.adjustments += gain;
        continue;
      }
      const income = categoryOf(books, l.category)?.kind === 'income';
      if (income) r.income += gain;
      else r.spending -= gain;
      r.byCategory.set(l.category, (r.byCategory.get(l.category) ?? 0) + (income ? gain : -gain));
    }
  }
  return r;
}

/** Why a payment can't be saved, or null. Its shape was already checked by `groupSchema`. */
export function groupProblem(g: Group, books: Pick<Books, 'accounts' | 'categories'> & { groups: Pick<Books['groups'], 'has'> }): string | null {
  for (const l of g.lines) {
    for (const id of [l.from, l.to]) {
      if (!id) continue;
      const a = books.accounts.get(id);
      if (!a) return "One of the accounts doesn't exist any more.";
      if (g.on < a.openingOn) return `${a.name} starts on ${a.openingOn}. Move its start date back first, or pick a later date.`;
    }
    if (l.category && !categoryOf(books, l.category)) return "That category doesn't exist any more.";
  }
  if (g.refundOf && !books.groups.has(g.refundOf)) return "The payment this refunds doesn't exist any more.";
  return null;
}

/** Why an account can't be changed like that, or null. */
export function accountProblem(id: string, next: Account, books: Books): string | null {
  for (const g of books.groups.values()) {
    if (g.on < next.openingOn && g.lines.some((l) => l.from === id || l.to === id)) return `${next.name} has a payment on ${g.on}, before that start date.`;
  }
  return null;
}
export const accountUsed = (id: string, books: Books) =>
  [...books.groups.values()].some((g) => g.lines.some((l) => l.from === id || l.to === id)) || [...books.checkpoints.values()].some((c) => c.account === id);
export const categoryUsed = (id: string, books: Books) => [...books.groups.values()].some((g) => g.lines.some((l) => l.category === id));

/** Settled days that a change would disturb. Editing a note or a category never does. */
export function disturbs(books: Books, before: Group | null, after: Group | null): Entry<Checkpoint>[] {
  const counted = (g: Group | null, c: Checkpoint) => (g?.status === 'posted' && g.on <= c.on ? effectOn(g, c.account) : 0);
  return [...books.checkpoints].filter(([, c]) => counted(before, c) !== counted(after, c));
}

/** Kosh minus bank for each settled day. Zero means they still agree. */
export function checkpointGaps(books: Books): Map<string, number> {
  const days = new Map<Day, Map<string, number>>();
  const out = new Map<string, number>();
  for (const [id, c] of books.checkpoints) {
    if (!days.has(c.on)) days.set(c.on, balances(books, c.on));
    out.set(id, (days.get(c.on)!.get(c.account) ?? 0) - c.bankPaise);
  }
  return out;
}

export interface CardBill {
  /** The day the last statement closed. */
  statementOn: Day;
  dueOn: Day | null;
  /** Owed on that statement and not yet paid. */
  duePaise: number;
}
/** Estimated from Kosh's own entries: the bank's statement always wins. */
export function cardBill(books: Books, id: string, today: Day): CardBill | null {
  const card = books.accounts.get(id);
  if (card?.kind !== 'card' || !card.statementDay) return null;
  const [y, m] = today.split('-').map(Number) as [number, number];
  const thisMonth = dayInMonth(y, m, card.statementDay);
  const statementOn = thisMonth <= today ? thisMonth : dayInMonth(y, m - 1, card.statementDay);
  let owed = -(balances(books, statementOn).get(id) ?? 0);
  for (const g of books.groups.values()) {
    if (g.status !== 'posted' || g.on <= statementOn || g.on > today) continue;
    for (const l of g.lines) if (l.to === id) owed -= l.paise;
  }
  let dueOn: Day | null = null;
  if (card.dueDay) {
    const [sy, sm] = statementOn.split('-').map(Number) as [number, number];
    const same = dayInMonth(sy, sm, card.dueDay);
    dueOn = same > statementOn ? same : dayInMonth(sy, sm + 1, card.dueDay);
  }
  return { statementOn, dueOn, duePaise: Math.max(0, owed) };
}

/** ₹100 between three is 33.34, 33.33, 33.33: not a paisa lost. */
export function splitEvenly(paise: number, people: number): number[] {
  const each = Math.floor(paise / people);
  return Array.from({ length: people }, (_, i) => each + (i < paise - each * people ? 1 : 0));
}

export type Twin = { id: string; sure: boolean };
/** Is this payment already here? Sure when a bank reference matches; otherwise only a reason to ask. */
export function findTwin(books: Books, g: Group, self?: string): Twin | null {
  const refs = new Set(g.refs.map((r) => r.toUpperCase()));
  let maybe: Twin | null = null;
  for (const [id, other] of books.groups) {
    if (id === self) continue;
    if (other.refs.some((r) => refs.has(r.toUpperCase()))) return { id, sure: true };
    if (maybe || refs.size > 0 && other.refs.length > 0 || other.status === 'void') continue;
    if (other.on < addDays(g.on, -1) || other.on > addDays(g.on, 1)) continue;
    if (g.at && other.at && Math.abs(g.at - other.at) > 10 * 60_000) continue;
    if ((!g.at || !other.at) && other.on !== g.on) continue;
    const accounts = new Set(g.lines.flatMap((l) => [l.from, l.to]).filter((a) => a !== null));
    if (accounts.size > 0 && [...accounts].every((a) => effectOn(g, a) === effectOn(other, a) && effectOn(g, a) !== 0)) maybe = { id, sure: false };
  }
  return maybe;
}

/** Refunds of a payment so far, in paise. More than was paid deserves a warning, not a refusal. */
export function refundedSoFar(books: Books, id: string): number {
  let sum = 0;
  for (const g of books.groups.values()) if (g.refundOf === id && g.status === 'posted') for (const l of g.lines) if (l.to && !l.from) sum += l.paise;
  return sum;
}
