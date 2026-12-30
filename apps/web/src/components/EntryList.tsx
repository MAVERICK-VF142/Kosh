import { effectOn, type Books, type Group } from '@kosh/core';
import { entrySheet } from '../lib/ui-state';
import { dayName, describe } from '../lib/words';
import { Money } from './Money';

/** With an account, amounts are what each payment did to it. */
function Row({ id, group, books, account }: { id: string; group: Group; books: Books; account?: string }) {
  const d = describe(group, books);
  const paise = account ? effectOn(group, account) : d.paise;
  const gain = account ? paise > 0 : d.kind === 'in';
  const quiet = group.status !== 'posted';
  return (
    <li>
      <button type="button" onClick={() => entrySheet.set({ id })} className="flex min-h-16 w-full items-center justify-between gap-4 py-2 text-left">
        <span className="min-w-0">
          <span className="block truncate font-semibold">{d.title}</span>
          <span className="block truncate text-sm text-muted">
            {quiet && <span className="font-semibold text-ink">{group.status === 'pending' ? 'Pending. ' : 'Failed. '}</span>}
            {d.detail}
          </span>
        </span>
        <Money paise={paise} sign={gain} className={`shrink-0 text-lg ${quiet ? 'text-muted' : gain ? 'text-in' : ''} ${group.status === 'void' ? 'line-through' : ''}`} />
      </button>
    </li>
  );
}

export function EntryList({ entries, books, account }: { entries: readonly (readonly [string, Group])[]; books: Books; account?: string }) {
  const days = new Map<string, (readonly [string, Group])[]>();
  for (const e of entries) days.set(e[1].on, [...(days.get(e[1].on) ?? []), e]);
  return [...days].map(([day, list]) => (
    <section key={day} className="mb-5">
      <h3 className="mb-1 text-sm font-semibold text-muted">{dayName(day)}</h3>
      <ul className="divide-y divide-line rounded-sheet bg-surface px-5 py-1">
        {list.map(([id, g]) => (
          <Row key={id} id={id} group={g} books={books} account={account} />
        ))}
      </ul>
    </section>
  ));
}
