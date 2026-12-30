import { addDays, comingUp, moveOn, type Books, type Group, type Repeat } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { Link, Navigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Choices } from '../components/controls';
import { Money } from '../components/Money';
import { Button, Field, Problem, SubPage } from '../components/ui';
import { commit, useBooks } from '../lib/books';
import { fromGroup } from '../lib/form';
import { useAddPayment, useBack } from '../lib/nav';
import { toast } from '../lib/ui-state';
import { dayName, describe, today } from '../lib/words';

const often = { week: 'Every week', month: 'Every month', year: 'Every year' };
const asGroup = (r: Repeat): Group => ({ on: r.nextOn, at: null, payee: r.payee, note: r.note, status: 'posted', refs: [], refundOf: null, lines: r.lines });
const when = (on: string) => {
  const now = today();
  return on < now ? `Was due ${dayName(on)}` : on === now ? 'Today' : on === addDays(now, 1) ? 'Tomorrow' : dayName(on);
};

function List({ rows, books }: { rows: readonly (readonly [string, Repeat])[]; books: Books }) {
  return (
    <ul className="divide-y divide-line rounded-sheet bg-surface px-5 py-1">
      {rows.map(([id, r]) => {
        const d = describe(asGroup(r), books);
        return (
          <li key={id}>
            <Link to="/repeats/$id" params={{ id }} className="flex min-h-16 items-center justify-between gap-4 py-2">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{d.title}</span>
                <span className={`block text-sm ${r.nextOn < today() ? 'font-semibold text-alert' : 'text-muted'}`}>{when(r.nextOn)}</span>
              </span>
              <Money paise={d.paise} sign={d.kind === 'in'} className={`shrink-0 text-lg ${d.kind === 'in' ? 'text-in' : ''}`} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** On Home: what is due, and what is due this week. */
export function ComingUp({ books }: { books: Books }) {
  const rows = comingUp(books, addDays(today(), 7));
  if (!books.repeats.size) return null;
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2>Coming up</h2>
        <Link to="/repeats" className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4">
          All repeats
        </Link>
      </div>
      {rows.length ? <List rows={rows} books={books} /> : <p className="text-muted">Nothing due in the next 7 days.</p>}
    </section>
  );
}

export function RepeatsPage() {
  const books = useBooks();
  const add = useAddPayment();
  return (
    <SubPage title="Repeats" onBack={useBack('/')}>
      {books.repeats.size ? (
        <List rows={comingUp(books, '9999-12-31')} books={books} />
      ) : (
        <p className="text-muted">Rent, salary, SIPs, subscriptions: add a payment, open its date line, and choose how often it repeats.</p>
      )}
      <Button className="mt-6 w-full" onClick={() => add({ start: {} })}>
        Add a payment
      </Button>
    </SubPage>
  );
}

export function RepeatPage() {
  const id = useParams({ strict: false }).id!;
  const books = useBooks();
  const live = books.repeats.get(id);
  const [first] = useState(live);
  const [stopping, setStopping] = useState(false);
  const back = useBack('/repeats');
  const add = useAddPayment();
  const change = useMutation({
    mutationFn: async ({ body, text, leave }: { body: Repeat | null; text: string; leave: boolean }) => {
      const before = live!;
      await commit({ kind: 'repeat', id, body });
      toast.set({ text, undo: () => commit({ kind: 'repeat', id, body: before }) });
      if (leave) back();
    },
  });
  const r = live ?? (change.isIdle ? undefined : first);
  if (!r) return <Navigate to="/repeats" replace />;
  const group = asGroup(r);
  const d = describe(group, books);
  const form = fromGroup(group, (a) => books.accounts.get(a)?.kind === 'person');
  const early = r.nextOn > today();
  return (
    <SubPage title={d.title} onBack={back}>
      <p className="text-4xl">
        <Money paise={d.paise} sign={d.kind === 'in'} />
      </p>
      <p className="mt-1 mb-6 text-muted">
        {d.detail}. {often[r.every]}
      </p>
      <div className="space-y-5">
        {form && (
          <Button className="w-full" onClick={() => add({ start: { ...form, on: early ? today() : r.nextOn }, repeat: { id, on: r.nextOn } })}>
            {early ? 'Save it early' : 'Check and save'}
          </Button>
        )}
        <Button look="quiet" className="w-full" busy={change.isPending} onClick={() => change.mutate({ body: moveOn(r), text: 'Skipped', leave: false })}>
          Skip this one
        </Button>
        <Field label="Next on" type="date" value={r.nextOn} max="2099-12-31" required onChange={(e) => e.target.value > '2000' && change.mutate({ body: { ...r, nextOn: e.target.value, day: Number(e.target.value.slice(8)) }, text: 'Saved', leave: false })} />
        <Choices label="How often" value={r.every} onChange={(every) => change.mutate({ body: { ...r, every }, text: 'Saved', leave: false })} options={[['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']]} />
        <p className="text-sm text-muted">Kosh never saves these by itself. You check each one, and can change the amount.</p>
        <Problem error={change.error} />
        {stopping ? (
          <div className="space-y-3">
            <p className="font-semibold">Stop repeating this? Payments you already saved stay.</p>
            <div className="grid grid-cols-2 gap-3">
              <Button look="quiet" onClick={() => setStopping(false)}>
                Keep it
              </Button>
              <Button look="danger" busy={change.isPending} onClick={() => change.mutate({ body: null, text: 'Stopped', leave: true })}>
                Stop
              </Button>
            </div>
          </div>
        ) : (
          <Button look="quiet" className="w-full" onClick={() => setStopping(true)}>
            Stop repeating
          </Button>
        )}
      </div>
    </SubPage>
  );
}
