import { categoryOf, type Books } from './books';
import { builtInCategories, type Account, type Group } from './records';
import type { Change } from './replica';

/** Someone in the family's book, under their own user id, so every device means the same one. The family owes them what they paid. */
const memberAccount = (name: string): Account => ({ name, kind: 'person', digits: null, note: 100, openingPaise: 0, openingOn: '2000-01-01', limitPaise: null, statementDay: null, dueDay: null, archived: false });

/**
 * What a person's payment looks like in the family's book: paid by them, for the same thing. Only the
 * shop, amount, category and day. Never the account, the note or the bank's reference. Null when
 * nothing in it was spending of their own.
 */
export function familyCopy(g: Group, member: string, mine: Books, family: Books): Group | null {
  const category = (key: string) => {
    if (Object.hasOwn(builtInCategories, key)) return key;
    const name = categoryOf(mine, key)?.name.toLowerCase();
    return [...family.categories].find(([, c]) => c.kind === 'expense' && !c.archived && c.name.toLowerCase() === name)?.[0] ?? 'other';
  };
  const lines = g.lines.flatMap((l) => {
    if ((l.from && l.to) || l.adjustment || !l.category || categoryOf(mine, l.category)?.kind !== 'expense') return [];
    return [{ from: l.from && member, to: l.to && member, paise: l.paise, category: category(l.category), adjustment: false }];
  });
  if (!lines.length) return null;
  return { on: g.on, at: g.at, payee: g.payee, note: '', status: g.status, refs: [], refundOf: g.refundOf && family.groups.has(g.refundOf) ? g.refundOf : null, lines };
}

/** Puts a payment in the family's book, or takes it out. It has the same id in both. */
export function shareChanges(id: string, copy: Group | null, member: { id: string; name: string }, family: Books): Change[] {
  if (!copy) return family.groups.has(id) ? [{ kind: 'group', id, body: null }] : [];
  return [...(family.accounts.has(member.id) ? [] : [{ kind: 'account' as const, id: member.id, body: memberAccount(member.name) }]), { kind: 'group', id, body: copy }];
}
