import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { House, Landmark, Plus, ReceiptIndianRupee, UsersRound } from 'lucide-react';
import { useEffect, type CSSProperties } from 'react';
import { lookAt, openBooks, openFamily, startAgain, useFamilyBook, useMine, useOpen, which } from '../lib/books';
import { isApp } from '../lib/api';
import { useSignedIn } from '../lib/session';
import { planFor } from '../lib/capture';
import { arrived, done, homeless, inbox, unread } from '../lib/inbox';
import { remind, remindOn, tapped } from '../lib/remind';
import { allReminders } from '../lib/reminders';
import { useAddPayment } from '../lib/nav';
import { toast } from '../lib/ui-state';
import { today } from '../lib/words';
import { Money } from './Money';
import { Toast } from './Toast';
import { Button } from './ui';

const tabs = [
  { to: '/', label: 'Home', Icon: House },
  { to: '/activity', label: 'Activity', Icon: ReceiptIndianRupee },
  { to: '/people', label: 'People', Icon: UsersRound },
  { to: '/accounts', label: 'Accounts', Icon: Landmark },
] as const;

const browsing = /^\/(activity|people|settings|safe|budgets|family|(cards|repeats)(\/[\da-f-]{36})?|accounts(\/[\da-f-]{36})?|entries\/[\da-f-]{36})?$/;

/** Says so when changes can't reach the server, so nobody closes the page thinking they did. */
function Waiting() {
  const { ready, unsent, problem } = useOpen();
  return (
    <p role="status" className="mb-4 rounded-control bg-surface px-5 py-3 text-sm empty:hidden">
      {ready && problem && (unsent ? `${unsent === 1 ? '1 change is' : `${unsent} changes are`} waiting to be saved.${isApp ? '' : ' Keep Kosh open.'}` : `Showing what was here before. ${problem}`)}
    </p>
  );
}

/** Opens a shared payment as soon as there are books to put it in. */
function useArrivals(path: string) {
  const add = useAddPayment();
  const go = useNavigate();
  const { books, ready } = useOpen();
  const id = arrived.use();
  const waits = homeless.use();
  const odd = unread.use();
  useEffect(() => {
    if (odd) void go({ to: '/unread' }); // only when a new one comes, so leaving the page works
  }, [odd, go]);
  // Once there's an account and its page has closed, the payment opens.
  useEffect(() => {
    if (!waits || !books.accounts.size || path === '/accounts/new') return;
    homeless.set(null);
    arrived.set(waits);
  }, [waits, books, path]);
  useEffect(() => {
    if (!id || !ready) return;
    // Someone's own payment, shared while an empty family book was on screen.
    if (!books.accounts.size && which.get() === 'family') return lookAt('mine');
    arrived.set(null);
    const capture = inbox.get().find((c) => c.id === id);
    if (!capture) return;
    if (!books.accounts.size) {
      homeless.set(id);
      return void go({ to: '/accounts/new' });
    }
    const plan = planFor(books, capture.payment, today());
    // Takes the place of a page that was only on the way here.
    const replace = path === '/paste' || path === '/add';
    if (!('already' in plan)) return add({ start: plan.start, capture, ...('join' in plan && { join: plan.join }) }, replace);
    done(id);
    void go({ to: '/entries/$id', params: { id: plan.already }, replace });
    toast.set({ text: 'Already saved' });
  }, [id, ready, books, path, add, go]);
}

/** Keeps the phone's reminders up to date, and opens the page of one that was tapped. */
function useReminders() {
  const go = useNavigate();
  const { family } = useSignedIn();
  const name = family?.name;
  const mine = useMine();
  const shared = useFamilyBook();
  // Waits for both, or the alarms of the slower one would be cleared and set again at every start.
  const ready = mine.ready && (!name || shared.ready || shared.stuck);
  const on = remindOn.use();
  const page = tapped.use();
  useEffect(() => {
    if (on && ready) void remind(allReminders(mine.books, name ? { name, books: shared.books } : null, today()), today());
  }, [on, ready, mine.books, shared.books, name]);
  useEffect(() => {
    if (!page) return;
    tapped.set(null);
    lookAt(page.family ? 'family' : 'mine');
    void go({ to: page.to, params: { id: page.id } });
  }, [page, go]);
}

/** Why the page for a new account opened after sharing a payment. */
function FirstAnAccount() {
  const id = homeless.use();
  const payment = inbox.use().find((c) => c.id === id)?.payment;
  if (!payment) return null;
  const out = payment.direction === 'out';
  return (
    <p role="status" className="mb-5 rounded-control border border-action p-4">
      <span className="block font-semibold">
        Kosh read your payment{payment.amountSure && <>: <Money paise={payment.paise} /></>}
        {payment.payee && ` ${out ? 'to' : 'from'} ${payment.payee}`}
      </span>
      First add the account it {out ? 'was paid from' : 'came into'}. The payment opens next.
    </p>
  );
}

function Stuck() {
  return (
    <section className="space-y-4">
      <h1>This phone's copy can't be opened</h1>
      <p className="text-muted">Close Kosh and open it again first. If this comes back, download everything from the server again. Anything this phone hadn't sent yet is lost if you do.</p>
      <Button look="quiet" onClick={() => void startAgain()}>
        Download again
      </Button>
    </section>
  );
}

/** Home chooses the book. Every other page says when it's the family's, so nothing private is put there by mistake. */
function WhichBook({ name, choose }: { name: string; choose: boolean }) {
  const now = which.use();
  if (!choose)
    return now === 'family' ? (
      <p className="mb-4 inline-flex max-w-full items-center gap-2 rounded-full bg-action px-4 py-1.5 text-sm font-semibold text-on-action">
        <UsersRound aria-hidden="true" size={16} className="shrink-0" />
        <span className="truncate">Family book: {name}</span>
      </p>
    ) : null;
  return (
    <fieldset className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-surface p-1">
      <legend className="sr-only">Book</legend>
      {(['mine', 'family'] as const).map((w) => (
        <label
          key={w}
          className="flex min-h-12 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-full px-4 font-semibold text-muted has-checked:bg-action has-checked:text-on-action has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
        >
          <input type="radio" name="book" className="sr-only" checked={now === w} onChange={() => lookAt(w)} />
          {w === 'family' && <UsersRound aria-hidden="true" size={18} className="shrink-0" />}
          <span className="truncate">{w === 'mine' ? 'Mine' : name}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Shell() {
  const { stuck } = useOpen();
  const { id: me, family } = useSignedIn();
  const familyId = family?.id ?? null;
  useEffect(() => openBooks(me), [me]);
  useEffect(() => openFamily(me, familyId), [me, familyId]);
  const path = useLocation({ select: (l) => l.pathname });
  useArrivals(path);
  useReminders();
  const add = useAddPayment();
  // On a phone, a page for doing one thing has the whole screen.
  const tabbed = browsing.test(path);
  // News about the last thing would cover the fields of the next.
  useEffect(() => {
    if (!tabbed) toast.set(null);
  }, [tabbed]);
  const here = tabs.findIndex((t) => t.to === path);
  const row = here + 1; // on a computer the add button comes first
  const column = here < 2 ? here : here + 1; // on a phone it's in the middle
  return (
    <div className="lg:pl-60">
      <main className={`mx-auto max-w-xl px-5 pt-[calc(1rem+var(--top))] ${tabbed ? 'pb-[calc(8rem+var(--bottom))]' : 'pb-[calc(1.5rem+var(--bottom))]'} lg:pt-12 lg:pb-12`}>
        {family && <WhichBook name={family.name} choose={path === '/'} />}
        <Waiting />
        {path === '/accounts/new' && <FirstAnAccount />}
        {stuck ? <Stuck /> : <Outlet />}
      </main>
      <div aria-hidden="true" className={`${tabbed ? '' : 'hidden'} pointer-events-none fixed inset-x-0 bottom-0 h-[calc(6.5rem+var(--bottom))] bg-linear-to-t from-ground from-45% to-transparent lg:hidden`} />
      <nav
        aria-label="Main"
        className={`${tabbed ? '' : 'max-lg:hidden'} fixed inset-x-3 bottom-[calc(0.75rem+var(--bottom))] mx-auto max-w-md rounded-sheet border border-line bg-surface p-1.5 lg:inset-x-auto lg:top-4 lg:bottom-4 lg:left-4 lg:w-52 lg:p-2`}
      >
        <ul className="relative grid grid-cols-5 lg:grid-cols-1 lg:gap-1">
          {here >= 0 && (
            <li
              aria-hidden="true"
              className="tab-mark absolute inset-y-0 left-0 w-1/5 translate-x-[calc(var(--column)*100%)] rounded-[22px] bg-action lg:h-12 lg:w-full lg:translate-x-0 lg:translate-y-[calc(var(--row)*(100%+0.25rem))]"
              style={{ '--column': column, '--row': row } as CSSProperties}
            />
          )}
          <li className="relative order-3 grid place-items-center lg:order-1">
            <button
              type="button"
              onClick={() => add({ start: {} }, path === '/add')}
              aria-label="Add a payment"
              className="grid size-14 place-items-center rounded-full bg-ink text-ground transition-[scale] duration-150 active:scale-90 motion-reduce:transition-none lg:flex lg:h-12 lg:w-full lg:items-center lg:gap-3 lg:rounded-[22px] lg:px-4 lg:font-semibold"
            >
              <Plus aria-hidden="true" size={26} />
              <span className="hidden lg:inline">Add</span>
            </button>
          </li>
          {tabs.map(({ to, label, Icon }, i) => (
            <li key={to} className={`relative ${i < 2 ? 'order-2' : 'order-4'}`}>
              <Link
                to={to}
                activeOptions={{ exact: true }}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[22px] text-sm text-muted transition-[color,scale] duration-200 active:scale-95 aria-[current=page]:font-semibold aria-[current=page]:text-on-action motion-reduce:transition-none lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base"
              >
                <Icon aria-hidden="true" size={22} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Toast />
    </div>
  );
}
