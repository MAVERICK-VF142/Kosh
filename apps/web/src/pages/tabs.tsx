import { balances, categoryOf, formatPaise, monthOf, report, shiftMonth, type AccountKind, type Books } from '@kosh/core';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, CreditCard, Plus } from 'lucide-react';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { EntryList } from '../components/EntryList';
import { Money } from '../components/Money';
import { Blank, noteColours } from '../components/Note';
import { Button, ButtonLink, Field, Page } from '../components/ui';
import { useOpen, which } from '../lib/books';
import { hidden } from '../lib/ui-state';
import { describe, monthName, sorted, today } from '../lib/words';

const AddLink = ({ label, to }: { label: string; to: '/accounts/new' | '/people/new' }) => (
  <Link to={to} aria-label={label} className="grid size-12 place-items-center rounded-full bg-surface">
    <Plus aria-hidden="true" />
  </Link>
);

/** Books that haven't arrived yet must not look like empty books. */
function Ready({ children }: { children: ReactNode }) {
  const { ready, problem } = useOpen();
  return ready ? children : <p role="status" className="text-muted">{problem ?? 'Opening your books'}</p>;
}

function Categories({ books, month }: { books: Books; month: string }) {
  const r = report(books, `${month}-01`, `${month}-31`);
  const list = [...r.byCategory].filter(([k, p]) => p > 0 && categoryOf(books, k)?.kind === 'expense').sort(([, a], [, b]) => b - a);
  const most = list[0]?.[1] ?? 1;
  const hide = hidden.use();
  return (
    <section className="mb-8">
      <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
        <div>
          <dt className="text-sm text-muted">Spent</dt>
          <dd className="text-3xl"><Money paise={r.spending} /></dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Received</dt>
          <dd className="text-3xl text-in"><Money paise={r.income} /></dd>
        </div>
      </dl>
      <ul className="space-y-3">
        {list.slice(0, 6).map(([key, paise]) => (
          <li key={key}>
            <span className="flex justify-between gap-4">
              <span className="truncate">{categoryOf(books, key)?.name}</span>
              <Money paise={paise} className="shrink-0" />
            </span>
            {!hide && (
              <span aria-hidden="true" className="mt-1 block h-1.5 rounded-full bg-surface">
                <span className="block h-full rounded-full bg-action" style={{ width: `${Math.max(1, (paise / most) * 100)}%` }} />
              </span>
            )}
          </li>
        ))}
      </ul>
      <ButtonLink look="quiet" className="mt-5 w-full" to="/insights" search={{ month }}>
        Insights
      </ButtonLink>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <ButtonLink look="quiet" to="/budgets">
          Budgets
        </ButtonLink>
        <ButtonLink look="quiet" to="/repeats">
          Repeats
        </ButtonLink>
      </div>
    </section>
  );
}

const PAGE = 60;
export function Activity() {
  const { books } = useOpen();
  const [month, setMonth] = useState(() => monthOf(today()));
  const [typed, setTyped] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const words = useDeferredValue(typed.trim().toLowerCase());
  const all = useMemo(() => sorted(books), [books]);
  const found = useMemo(() => {
    if (!words) return all.filter(([, g]) => monthOf(g.on) === month);
    return all.filter(([, g]) => {
      const d = describe(g, books);
      const category = g.lines.map((l) => (l.category ? categoryOf(books, l.category)?.name : '')).join(' ');
      const amounts = `${formatPaise(Math.abs(d.paise))} ${Math.abs(d.paise) / 100}`;
      const text = `${d.title} ${d.detail} ${category} ${g.note} ${g.refs.join(' ')} ${amounts}`.toLowerCase();
      return words.split(/\s+/).every((w) => text.includes(w));
    });
  }, [all, books, month, words]);
  const step = (by: number) => {
    setMonth(shiftMonth(month, by));
    setLimit(PAGE);
  };
  return (
    <Page title="Activity">
      <Ready>
        {!books.groups.size ? (
          <Blank seed="activity" colour={50} title="Nothing here yet" text="Tap the plus to add what you spend, receive or move. It will be listed here by day." />
        ) : (
          <>
            <div className="mb-5">
              <Field label="Search all months" type="search" value={typed} autoComplete="off" onChange={(e) => (setTyped(e.target.value), setLimit(PAGE))} placeholder="Shop, person, amount or note" />
            </div>
            {words ? (
              <p role="status" className="mb-5 text-muted">{found.length === 1 ? '1 payment' : `${found.length} payments`}</p>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <button type="button" aria-label="Month before" onClick={() => step(-1)} className="-ml-3 grid size-12 place-items-center">
                    <ChevronLeft aria-hidden="true" />
                  </button>
                  <h2 aria-live="polite">{monthName(month)}</h2>
                  <button type="button" aria-label="Month after" disabled={month >= monthOf(today()) && !all.some(([, g]) => monthOf(g.on) > month)} onClick={() => step(1)} className="-mr-3 grid size-12 place-items-center disabled:opacity-30">
                    <ChevronRight aria-hidden="true" />
                  </button>
                </div>
                {found.length > 0 && <Categories books={books} month={month} />}
              </>
            )}
            {!found.length && <p className="text-muted">{words ? 'Try fewer words, or only the amount.' : 'Nothing in this month.'}</p>}
            <EntryList entries={found.slice(0, limit)} books={books} />
            {found.length > limit && (
              <Button look="quiet" className="w-full" onClick={() => setLimit(limit + PAGE)}>
                Show more
              </Button>
            )}
          </>
        )}
      </Ready>
    </Page>
  );
}

export function People() {
  const ours = which.use() === 'family';
  const { books } = useOpen();
  const now = balances(books);
  const people = [...books.accounts].filter(([id, a]) => a.kind === 'person' && (!a.archived || now.get(id))).sort(([a], [b]) => Math.abs(now.get(b) ?? 0) - Math.abs(now.get(a) ?? 0));
  const owed = people.reduce((sum, [id]) => sum + Math.max(0, now.get(id) ?? 0), 0);
  const owe = people.reduce((sum, [id]) => sum + Math.max(0, -(now.get(id) ?? 0)), 0);
  return (
    <Page title="People" action={people.length > 0 && <AddLink label="Add a person" to="/people/new" />}>
      <Ready>
        {!people.length ? (
          <>
            <Blank seed="people" colour={2000} title="Nobody owes anyone" text="Add a person, then split a bill with them or note what you lent." />
            <ButtonLink className="mt-5" to="/people/new">Add a person</ButtonLink>
          </>
        ) : (
          <>
            <dl className="mb-6 flex flex-wrap gap-x-8 gap-y-2">
              <div>
                <dt className="text-sm text-muted">{ours ? 'Owed to the family' : 'Owed to you'}</dt>
                <dd className="text-3xl"><Money paise={owed} /></dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{ours ? 'The family owes' : 'You owe'}</dt>
                <dd className="text-3xl"><Money paise={owe} /></dd>
              </div>
            </dl>
            <ul className="divide-y divide-line rounded-sheet bg-surface px-5 py-1">
              {people.map(([id, a]) => {
                const paise = now.get(id) ?? 0;
                return (
                  <li key={id}>
                    <Link to="/accounts/$id" params={{ id }} className="flex min-h-16 items-center justify-between gap-4 py-2">
                      <span className="min-w-0 truncate font-semibold">{a.name}</span>
                      <span className="shrink-0 text-right">
                        {paise === 0 ? <span className="text-muted">Settled</span> : <Money paise={Math.abs(paise)} className="text-lg" />}
                        {paise !== 0 && <span className="block text-sm text-muted">{paise > 0 ? (ours ? 'owes the family' : 'owes you') : ours ? 'paid for the family' : 'you owe'}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Ready>
    </Page>
  );
}

const sections: [string, AccountKind[]][] = [
  ['Banks, wallets and cash', ['bank', 'wallet', 'cash']],
  ['Credit cards', ['card']],
  ['Loans', ['loan']],
  ['Investments', ['asset']],
];
export function Accounts() {
  const { books } = useOpen();
  const now = balances(books);
  const own = [...books.accounts].filter(([, a]) => a.kind !== 'person');
  const list = (title: string, rows: typeof own) =>
    rows.length > 0 && (
      <section key={title} className="mb-6">
        <h2 className="mb-2 flex items-baseline justify-between gap-4 text-base">
          {title}
          <Money paise={rows.reduce((sum, [id]) => sum + (now.get(id) ?? 0), 0)} className="text-muted" />
        </h2>
        <ul className="divide-y divide-line rounded-sheet bg-surface px-5 py-1">
          {rows.map(([id, a]) => (
            <li key={id}>
              <Link to="/accounts/$id" params={{ id }} className="flex min-h-16 items-center gap-4 py-2">
                <span aria-hidden="true" className="h-6 w-10 shrink-0 rounded-[6px]" style={{ background: noteColours[a.note][2] }} />
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {a.name} {a.digits && <span className="font-normal text-muted">{a.digits}</span>}
                </span>
                <Money paise={now.get(id) ?? 0} className="shrink-0 text-lg" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  return (
    <Page title="Accounts" action={own.length > 0 && <AddLink label="Add an account" to="/accounts/new" />}>
      <Ready>
        {!own.length ? (
          <>
            <Blank seed="accounts" colour={500} title="No accounts yet" text="Add your banks, cards, wallets and cash. Each gets its own note." />
            <ButtonLink className="mt-5" to="/accounts/new">Add an account</ButtonLink>
          </>
        ) : (
          <>
            {sections.map(([title, kinds]) => list(title, own.filter(([, a]) => !a.archived && kinds.includes(a.kind))))}
            {list('Archived', own.filter(([, a]) => a.archived))}
            <p className="flex justify-between gap-4 px-5 font-semibold">
              Everything, with people <Money paise={[...now.values()].reduce((a, b) => a + b, 0)} />
            </p>
          </>
        )}
        {which.get() === 'mine' && <Link to="/cards" className="mt-8 flex min-h-16 items-center gap-4 rounded-sheet bg-surface px-5 py-2">
          <CreditCard aria-hidden="true" className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Saved cards</span>
            <span className="block text-sm text-muted">{books.savedCards.size ? `${books.savedCards.size} locked with your card password` : 'Keep your card numbers here, locked'}</span>
          </span>
          <ChevronRight aria-hidden="true" className="shrink-0" />
        </Link>}
      </Ready>
    </Page>
  );
}
