import { balances, cardBill, checkpointGaps, pending } from '@kosh/core';
import { Link, Navigate, useParams } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AccountSheet } from '../components/AccountSheet';
import { EntryList } from '../components/EntryList';
import { ImportSheet } from '../components/ImportSheet';
import { MatchSheet } from '../components/MatchSheet';
import { Money } from '../components/Money';
import { Note } from '../components/Note';
import { Button, Page } from '../components/ui';
import { useOpen } from '../lib/books';
import { entrySheet } from '../lib/ui-state';
import { dayName, kindNames, sorted, today } from '../lib/words';

const PAGE = 60;
export function AccountPage() {
  const { id } = useParams({ from: '/inside/accounts/$id' });
  const { books, ready, problem } = useOpen();
  const [sheet, setSheet] = useState<'edit' | 'match' | 'import' | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const entries = useMemo(() => sorted(books).filter(([, g]) => g.lines.some((l) => l.from === id || l.to === id)), [books, id]);
  const account = books.accounts.get(id);
  if (!ready) return <p role="status" className="text-muted">{problem ?? 'Opening your books'}</p>;
  if (!account) return <Navigate to="/accounts" replace />;

  const person = account.kind === 'person';
  const paise = balances(books).get(id) ?? 0;
  const waiting = pending(books).get(id) ?? 0;
  const bill = cardBill(books, id, today());
  const [lastId, last] = [...books.checkpoints].filter(([, c]) => c.account === id).sort(([, a], [, b]) => (a.on < b.on ? 1 : -1))[0] ?? [];
  const gap = lastId ? (checkpointGaps(books).get(lastId) ?? 0) : 0;
  const owing = paise < 0 && account.kind !== 'bank' && account.kind !== 'cash' && account.kind !== 'wallet';
  const label = person ? (paise > 0 ? 'Owes you' : paise < 0 ? 'You owe' : 'Settled') : owing ? 'You owe' : account.kind === 'card' ? 'Paid ahead' : 'Balance';
  const home = person ? '/people' : '/accounts';
  const settle = () =>
    entrySheet.set({ start: paise > 0 ? { type: 'move', account: id, to: '', paise } : { type: 'move', to: id, paise: -paise } });

  return (
    <Page
      title={account.name}
      back={
        <Link to={home} aria-label="Back" className="-ml-3 grid size-12 shrink-0 place-items-center">
          <ArrowLeft aria-hidden="true" />
        </Link>
      }
    >
      <Note seed={id} colour={account.note} className="aspect-[9/5] w-full">
        <div className="p-5">
          <p className="font-semibold">{label}</p>
          <p className="text-3xl">
            <Money paise={owing || person ? Math.abs(paise) : paise} />
          </p>
        </div>
      </Note>
      <dl className="my-5 space-y-1 [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&_dt]:text-muted">
        {!person && (
          <div>
            <dt>{kindNames[account.kind]}</dt>
            <dd>{account.digits}</dd>
          </div>
        )}
        {waiting !== 0 && (
          <div>
            <dt>Still pending</dt>
            <dd><Money paise={waiting} sign /></dd>
          </div>
        )}
        {bill && (
          <div>
            <dt>
              Bill of {dayName(bill.statementOn)}
              {bill.dueOn && bill.duePaise > 0 && `, due ${dayName(bill.dueOn)}`}
            </dt>
            <dd>{bill.duePaise ? <Money paise={bill.duePaise} /> : 'Paid'}</dd>
          </div>
        )}
        {account.limitPaise && (
          <div>
            <dt>Left of your limit</dt>
            <dd><Money paise={account.limitPaise + Math.min(0, paise + Math.min(0, waiting))} /></dd>
          </div>
        )}
        {last && (
          <div className={gap ? 'font-semibold text-alert' : ''}>
            <dt>{gap ? `No longer matches ${dayName(last.on)}` : 'Matched up to'}</dt>
            <dd>{gap ? <Money paise={Math.abs(gap)} /> : dayName(last.on)}</dd>
          </div>
        )}
      </dl>
      <div className="mb-8 grid grid-cols-2 gap-3 [&>:last-child:nth-child(odd)]:col-span-2">
        {person ? (
          <Button disabled={paise === 0} onClick={settle}>
            {paise > 0 ? 'They paid me' : 'I paid them'}
          </Button>
        ) : bill?.duePaise ? (
          <Button onClick={() => entrySheet.set({ start: { type: 'move', to: id, paise: bill.duePaise } })}>Pay the bill</Button>
        ) : (
          <Button onClick={() => entrySheet.set({ start: { account: id } })}>Add a payment</Button>
        )}
        {!person && (
          <Button look="quiet" onClick={() => setSheet('match')}>
            {account.kind === 'cash' ? 'Count cash' : 'Match balance'}
          </Button>
        )}
        {['bank', 'card', 'wallet'].includes(account.kind) && (
          <Button look="quiet" onClick={() => setSheet('import')}>
            Add a statement
          </Button>
        )}
        <Button look="quiet" onClick={() => setSheet('edit')}>
          Edit
        </Button>
      </div>
      {entries.length ? <EntryList entries={entries.slice(0, limit)} books={books} account={id} /> : <p className="text-muted">No payments here yet.</p>}
      {entries.length > limit && (
        <Button look="quiet" className="w-full" onClick={() => setLimit(limit + PAGE)}>
          Show more
        </Button>
      )}
      {sheet === 'edit' && <AccountSheet id={id} onClose={() => setSheet(null)} />}
      {sheet === 'import' && <ImportSheet id={id} onClose={() => setSheet(null)} />}
      {sheet === 'match' && <MatchSheet id={id} onClose={() => setSheet(null)} />}
    </Page>
  );
}
