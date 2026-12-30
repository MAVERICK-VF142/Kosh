import { budgetId, budgetsFor, builtInCategories, categoryOf, parseRupees, report, safeToSpend, type BudgetNow, type Books, type Safe } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { Link, Navigate, useParams } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { AmountField } from '../components/controls';
import { Money } from '../components/Money';
import { Button, Problem, Section, SubPage } from '../components/ui';
import { commit, useBooks } from '../lib/books';
import { useBack } from '../lib/nav';
import { hidden, toast } from '../lib/ui-state';
import { describe, plainDay, today } from '../lib/words';

const untilText = (s: Safe) => (s.payday ? `until money comes on ${plainDay(s.until)}` : `until ${plainDay(s.until)}`);

/** On Home, once there is something to keep money for. */
export function SafeLine({ books }: { books: Books }) {
  const s = safeToSpend(books, today());
  if (!s.cards && !s.due.length) return null;
  return (
    <Link to="/safe" className="flex min-h-16 items-center justify-between gap-4 rounded-sheet bg-surface px-5 py-2">
      <span className="min-w-0">
        <span className={`block font-semibold ${s.left < 0 ? 'text-alert' : ''}`}>
          <Money paise={Math.abs(s.left)} /> {s.left < 0 ? 'short' : 'safe to spend'}
        </span>
        <span className="block text-sm text-muted">{untilText(s)}</span>
      </span>
      <ChevronRight aria-hidden="true" className="shrink-0" />
    </Link>
  );
}

export function SafePage() {
  const books = useBooks();
  const s = safeToSpend(books, today());
  const row = 'flex min-h-14 items-center justify-between gap-4';
  return (
    <SubPage title="Safe to spend" onBack={useBack('/')}>
      <p className={`text-5xl ${s.left < 0 ? 'text-alert' : ''}`}>
        <Money paise={s.left} />
      </p>
      <p className="mt-1 mb-6 text-muted">{untilText(s)}</p>
      <dl className="divide-y divide-line rounded-sheet bg-surface px-5 py-1">
        <div className={row}>
          <dt>In banks, wallets and cash</dt>
          <dd><Money paise={s.have} /></dd>
        </div>
        {s.cards > 0 && (
          <div className={row}>
            <dt>Owed on credit cards</dt>
            <dd><Money paise={-s.cards} /></dd>
          </div>
        )}
        {s.due.map(({ id, repeat, paise, times }) => (
          <div key={id} className={row}>
            <dt className="min-w-0">
              <Link to="/repeats/$id" params={{ id }} className="inline-flex min-h-12 items-center underline underline-offset-4">
                {describe({ on: repeat.nextOn, at: null, payee: repeat.payee, note: '', status: 'posted', refs: [], refundOf: null, lines: repeat.lines }, books).title}
                {times > 1 && `, ${times} times`}
              </Link>
            </dt>
            <dd className="shrink-0"><Money paise={-paise} /></dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-muted">This knows only what's in Kosh. Payments that don't repeat, and bills not added yet, aren't taken off.</p>
    </SubPage>
  );
}

function Bar({ b }: { b: BudgetNow }) {
  const over = b.spent > b.paise;
  const hide = hidden.use();
  return (
    <Link to="/budgets/$id" params={{ id: b.category }} className="block py-3">
      <span className="flex justify-between gap-4">
        <span className="min-w-0 truncate font-semibold">{b.name}</span>
        <span className={`shrink-0 ${over ? 'font-semibold text-alert' : 'text-muted'}`}>
          <Money paise={Math.abs(b.paise - b.spent)} /> {over ? 'over' : 'left'}
        </span>
      </span>
      {!hide && (
        <span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded-full bg-ground">
          <span className={`block h-full rounded-full ${over ? 'bg-alert' : 'bg-action'}`} style={{ width: `${Math.min(100, (b.spent / b.paise) * 100)}%` }} />
        </span>
      )}
    </Link>
  );
}

/** On Home, when there are any. */
export function Budgets({ books }: { books: Books }) {
  const list = budgetsFor(books, today().slice(0, 7));
  if (!list.length) return null;
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2>Budgets</h2>
        <Link to="/budgets" className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4">
          All budgets
        </Link>
      </div>
      <div className="divide-y divide-line rounded-sheet bg-surface px-5 py-1">
        {list.slice(0, 3).map((b) => <Bar key={b.category} b={b} />)}
      </div>
    </section>
  );
}

export function BudgetsPage() {
  const books = useBooks();
  const month = today().slice(0, 7);
  const list = budgetsFor(books, month);
  const have = new Set(list.map((b) => b.category));
  const spent = report(books, `${month}-01`, `${month}-31`).byCategory;
  const rest = [...Object.entries(builtInCategories), ...books.categories]
    .filter(([k, c]) => c.kind === 'expense' && !c.archived && !have.has(k))
    .sort(([a], [b]) => (spent.get(b) ?? 0) - (spent.get(a) ?? 0));
  return (
    <SubPage title="Budgets" onBack={useBack('/activity')}>
      <p className="mb-6 text-muted">The most you want to spend on something in a month. Each month starts again.</p>
      {list.length > 0 && <div className="mb-8 divide-y divide-line rounded-sheet bg-surface px-5 py-1">{list.map((b) => <Bar key={b.category} b={b} />)}</div>}
      <Section title="Add a budget">
        <ul className="divide-y divide-line">
          {rest.map(([k, c]) => (
            <li key={k}>
              <Link to="/budgets/$id" params={{ id: k }} className="flex min-h-14 items-center justify-between gap-4">
                <span className="min-w-0 truncate font-semibold">{c.name}</span>
                {(spent.get(k) ?? 0) > 0 && <span className="shrink-0 text-sm text-muted"><Money paise={spent.get(k)!} /> this month</span>}
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </SubPage>
  );
}

export function BudgetPage() {
  const category = useParams({ strict: false }).id!;
  const books = useBooks();
  const name = categoryOf(books, category)?.name;
  const id = budgetId(category);
  const old = books.budgets.get(id);
  const back = useBack('/budgets');
  const save = useMutation({
    mutationFn: async (typed: string | null) => {
      const paise = typed === null ? 0 : parseRupees(typed);
      if (typed !== null && !paise) throw new Error('Enter an amount above zero');
      await commit({ kind: 'budget', id, body: typed === null ? null : { category, paise: paise! } });
      toast.set({ text: typed === null ? 'Budget removed' : 'Saved', undo: () => commit({ kind: 'budget', id, body: old ?? null }) });
      back();
    },
  });
  if (!name) return <Navigate to="/budgets" replace />;
  return (
    <SubPage title={name} onBack={back}>
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), save.mutate(String(new FormData(e.currentTarget).get('amount'))))}>
        <AmountField label="Most to spend in a month" name="amount" defaultValue={old ? String(old.paise / 100) : ''} autoFocus required />
        <Problem error={save.error} />
        <Button type="submit" className="w-full" busy={save.isPending}>
          Save budget
        </Button>
        {old && (
          <Button look="quiet" className="w-full" busy={save.isPending} onClick={() => save.mutate(null)}>
            Remove budget
          </Button>
        )}
      </form>
    </SubPage>
  );
}
