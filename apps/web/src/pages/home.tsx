import { balances, cardBill, report, type Books, type Me } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Eye, EyeOff } from 'lucide-react';
import { EntryList } from '../components/EntryList';
import { Money } from '../components/Money';
import { Blank, Note } from '../components/Note';
import { Button, ButtonLink, Page, Problem } from '../components/ui';
import { api } from '../lib/api';
import { useOpen, which } from '../lib/books';
import { arrived, inbox } from '../lib/inbox';
import { queries, useSignedIn } from '../lib/session';
import { InsightLine } from './insights';
import { Budgets, SafeLine } from './plan';
import { ComingUp } from './repeats';
import { hidden, setHidden } from '../lib/ui-state';
import { dayName, monthName, sorted, today } from '../lib/words';

const Avatar = ({ me }: { me: Me }) => (
  <Link to="/settings" aria-label="Settings" className="grid size-12 shrink-0 place-items-center rounded-full bg-surface text-lg font-semibold">
    {[...me.name][0]?.toUpperCase()}
  </Link>
);
function HideButton() {
  const hide = hidden.use();
  const Icon = hide ? EyeOff : Eye;
  return (
    <button type="button" aria-pressed={hide} aria-label="Hide amounts" onClick={() => setHidden(!hide)} className="grid size-12 shrink-0 place-items-center rounded-full bg-surface">
      <Icon aria-hidden="true" size={22} />
    </button>
  );
}

const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

/** An admin can reset a password. The owner always hears about it, on every device. */
function ResetNotice({ at }: { at: number }) {
  const seen = useMutation({
    mutationFn: () => api('POST', '/auth/reset-seen'),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['me'] }),
  });
  return (
    <section className="mb-6 rounded-sheet border border-alert p-5">
      <h2>Your password was reset</h2>
      <p className="mt-1 mb-4 text-muted">
        The person who runs this server made a reset link, and it was used on {when.format(at)}. If that wasn't you, change your password in Settings and talk to them.
      </p>
      <Problem error={seen.error} />
      <Button look="quiet" busy={seen.isPending} onClick={() => seen.mutate()}>
        That was me
      </Button>
    </section>
  );
}

function Clashes() {
  const { clashes } = useOpen();
  if (!clashes.length) return null;
  return (
    <section className="mb-6 rounded-sheet border border-action p-5">
      <h2>{clashes.length === 1 ? 'One change needs you' : `${clashes.length} changes need you`}</h2>
      <p className="mt-1 mb-4 text-muted">Kosh couldn't save these by itself. Nothing is lost.</p>
      <ButtonLink look="quiet" to="/review">
        Look at {clashes.length === 1 ? 'it' : 'the first'}
      </ButtonLink>
    </section>
  );
}

/** Shared payments that were closed without saving. */
function Inbox() {
  const waiting = inbox.use();
  if (!waiting.length) return null;
  return (
    <section className="mb-6 rounded-sheet border border-action p-5">
      <h2>{waiting.length === 1 ? 'One shared payment to check' : `${waiting.length} shared payments to check`}</h2>
      <ul className="mt-2 divide-y divide-line">
        {waiting.map(({ id, payment }) => (
          <li key={id}>
            <button type="button" className="flex min-h-14 w-full items-center justify-between gap-4 text-left font-semibold" onClick={() => arrived.set(id)}>
              <span className="truncate">{payment.payee || (payment.direction === 'out' ? 'Paid' : 'Received')}</span>
              {payment.amountSure ? <Money paise={payment.paise} className="shrink-0" /> : <span className="shrink-0 text-muted">Check the amount</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Accounts as notes in a wallet: each shows its top edge, the last one shows whole. */
function Wallet({ books, now }: { books: Books; now: Map<string, number> }) {
  const list = [...books.accounts].filter(([, a]) => !a.archived && ['bank', 'card', 'cash', 'wallet'].includes(a.kind));
  const shown = list.slice(0, 5);
  return (
    <ul>
      {shown.map(([id, a], i) => {
        const paise = now.get(id) ?? 0;
        const owed = a.kind === 'card' && paise < 0;
        return (
          <li key={id} className={i ? '-mt-[calc(55.5%-4.75rem)]' : ''}>
            <Link to="/accounts/$id" params={{ id }} className="note-in block rounded-note" style={{ animationDelay: `${i * 60}ms` }}>
              <Note seed={id} colour={a.note} className="note-edge aspect-[9/5] w-full">
                <span className="block px-5 pt-2.5">
                  <span className="block w-[55%] truncate font-semibold">{a.name}</span>
                  <span className="block text-2xl/7">
                    {owed && <span className="text-base font-semibold">You owe </span>}
                    <Money paise={owed ? -paise : paise} />
                  </span>
                </span>
              </Note>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Home() {
  const me = useSignedIn();
  const { books, ready, problem } = useOpen();
  const shared = which.use() === 'family';
  const day = today();
  const month = day.slice(0, 7);
  const now = balances(books);
  const active = [...books.accounts].filter(([, a]) => !a.archived);
  const have = active.filter(([, a]) => ['bank', 'cash', 'wallet'].includes(a.kind)).reduce((sum, [id]) => sum + (now.get(id) ?? 0), 0);
  const r = report(books, `${month}-01`, `${month}-31`);
  const bills = active.flatMap(([id, a]) => {
    const bill = cardBill(books, id, day);
    return bill && bill.duePaise > 0 ? [{ id, name: a.name, ...bill }] : [];
  });
  const recent = sorted(books).slice(0, 5);

  return (
    <Page title={monthName(month)} action={<><HideButton /><Avatar me={me} /></>}>
      {me.adminResetAt && <ResetNotice at={me.adminResetAt} />}
      <Clashes />
      <Inbox />
      {!ready ? (
        <p role="status" className="text-muted">{problem ?? 'Opening your books'}</p>
      ) : !books.accounts.size ? (
        <>
          <Blank seed={me.id} colour={200} title={shared ? 'Add the first family account' : 'Add your first account'} text={shared ? 'A joint account, or the cash kept at home. Everyone in the family sees it.' : "Start with the bank or cash you use most. You only need its name and what's in it now."} />
          <ButtonLink className="mt-5" to="/accounts/new">
            Add an account
          </ButtonLink>
        </>
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="text-base font-semibold text-muted">In banks, wallets and cash</h2>
            <p className="text-5xl">
              <Money paise={have} />
            </p>
            <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
              <span>
                <Money paise={r.spending} /> <span className="text-muted">spent this month</span>
              </span>
              <span>
                <Money paise={r.income} className="text-in" /> <span className="text-muted">received</span>
              </span>
            </p>
          </section>
          <div className="space-y-3 empty:hidden">
            <SafeLine books={books} />
            <InsightLine books={books} />
          </div>
          {bills.length > 0 && (
            <ul className="divide-y divide-line rounded-sheet bg-surface px-5 py-1">
              {bills.map((b) => (
                <li key={b.id}>
                  <Link to="/accounts/$id" params={{ id: b.id }} className="flex min-h-16 items-center justify-between gap-4 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{b.name} bill</span>
                      <span className={`block text-sm ${b.dueOn && b.dueOn < day ? 'font-semibold text-alert' : 'text-muted'}`}>
                        {b.dueOn ? `${b.dueOn < day ? 'Was due' : 'Due'} ${dayName(b.dueOn)}` : `Statement of ${dayName(b.statementOn)}`}
                      </span>
                    </span>
                    <Money paise={b.duePaise} className="shrink-0 text-lg" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Wallet books={books} now={now} />
          <ComingUp books={books} />
          <Budgets books={books} />
          {recent.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2>Latest</h2>
                <Link to="/activity" className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4">
                  See all
                </Link>
              </div>
              <EntryList entries={recent} books={books} />
            </section>
          )}
        </div>
      )}
    </Page>
  );
}
