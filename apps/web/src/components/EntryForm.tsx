import {
  balances, builtInCategories, disturbs, findTwin, formatPaise, moveOn, newId, parseRupees, refundedSoFar, repeatOf, splitEvenly, timeId,
  type Books, type Category, type Change, type Group, type Repeat,
} from '@kosh/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CircleAlert, Plus, X } from 'lucide-react';
import { Link, Navigate } from '@tanstack/react-router';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { api, isApp } from '../lib/api';
import { bookPath, commit, commitBoth, useBooks } from '../lib/books';
import type { Capture } from '../lib/capture';
import { fromGroup, missing, toLines, type Form, type FormStart, type Place } from '../lib/form';
import { done, pickPicture, take } from '../lib/inbox';
import { unshare, useShare } from '../lib/share';
import { draft, toast, type Draft } from '../lib/ui-state';
import { dayName, describe, sorted, today } from '../lib/words';
import { AccountSelect, AmountField, Choices, Select } from './controls';
import { Money } from './Money';
import { Bottom, Button, ButtonLink, Field, Problem, SubPage } from './ui';

/** A new payment, or a shared one to check. */
export function AddPayment({ onClose }: { onClose: () => void }) {
  const open = draft.use();
  // Closing clears the draft, but this page still shows for a moment.
  const [shown, setShown] = useState<Draft>(open ?? { start: {} });
  if (open && open !== shown) setShown(open);
  // Only itself: a payment shared a moment later may have taken this page already.
  const close = () => {
    if (draft.get() && draft.get() !== shown) return;
    draft.set(null);
    onClose();
  };
  return <New key={shown.capture?.id ?? (shown.repeat ? timeId(shown.repeat.id, shown.repeat.on) : 'new')} {...shown} onClose={close} />;
}

/** A second half of a transfer becomes an edit of the first half. */
function New({ start, capture, join, repeat, onClose }: Draft & { onClose: () => void }) {
  const books = useBooks();
  const [before] = useState(() => (join ? books.groups.get(join) : undefined));
  return <Editor start={start} capture={capture} id={before && join} before={before} repeat={repeat} onClose={onClose} />;
}

export function Paste({ onClose }: { onClose: () => void }) {
  const { accounts } = useBooks();
  const [say, setSay] = useState<string | null>(null);
  if (!accounts.size) return <NoAccounts onClose={onClose} />;
  return (
    <SubPage title="Paste payment text" onBack={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          setSay(take(String(new FormData(e.currentTarget).get('text')))); // what it read opens by itself
        }}
      >
        <div>
          <label htmlFor="paste-text" className="mb-1.5 block font-semibold">
            Message from your bank or payment app
          </label>
          <textarea id="paste-text" name="text" rows={6} maxLength={5000} required autoComplete="off" className="w-full rounded-control border border-edge bg-ground p-4 text-ink" />
          <p className="mt-1.5 text-sm text-muted">It's read on this device. You check it before it's saved.</p>
        </div>
        <Problem error={say ? new Error(say) : null} />
        <Button type="submit" className="w-full">
          Read it
        </Button>
      </form>
    </SubPage>
  );
}

const NoAccounts = ({ onClose }: { onClose: () => void }) => (
  <SubPage title="Add an account first" onBack={onClose}>
    <p className="mb-5 text-muted">Kosh needs to know where the money comes from: your bank, card or cash.</p>
    <ButtonLink to="/accounts/new" replace className="w-full">
      Add an account
    </ButtonLink>
  </SubPage>
);

const text = (paise: number) => (paise ? (paise / 100).toFixed(paise % 100 ? 2 : 0) : '');

/** What was used lately comes first. */
function usual(books: Books): Form {
  const recent = sorted(books).slice(0, 200);
  const mine = (id: string | null) => {
    const a = id ? books.accounts.get(id) : undefined;
    return a && !a.archived && ['bank', 'card', 'cash', 'wallet'].includes(a.kind);
  };
  const last = recent.flatMap(([, g]) => g.lines.map((l) => l.from)).find(mine);
  const any = [...books.accounts].find(([id]) => mine(id))?.[0];
  return { type: 'out', paise: 0, account: last ?? any ?? '', to: '', category: '', shares: [], charge: { paise: 0, category: 'fees' }, on: today(), payee: '', note: '', pending: false };
}

function useCategories(kind: Category['kind']) {
  const books = useBooks();
  return useMemo(() => {
    const uses = new Map<string, number>();
    for (const g of books.groups.values()) for (const l of g.lines) if (l.category) uses.set(l.category, (uses.get(l.category) ?? 0) + 1);
    return [...Object.entries(builtInCategories), ...books.categories]
      .filter(([, c]) => c.kind === kind && !c.archived)
      .sort(([a], [b]) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0));
  }, [books, kind]);
}

function CategoryPick({ kind, value, onChange, label }: { kind: Category['kind']; value: string; onChange: (v: string) => void; label: string }) {
  const all = useCategories(kind);
  const top = all.slice(0, 6);
  const shown = value && !top.some(([k]) => k === value) ? [...top.slice(0, 5), ...all.filter(([k]) => k === value)] : top;
  return (
    <div className="space-y-3">
      <Choices look="chips" label={label} value={value} onChange={onChange} options={shown.map(([k, c]) => [k, c.name] as const)} />
      {all.length > 6 && (
        <select aria-label={`More for ${label.toLowerCase()}`} value="" onChange={(e) => onChange(e.target.value)} className="min-h-12 rounded-control bg-transparent font-semibold text-ink underline underline-offset-4">
          <option value="">More categories</option>
          {all.map(([k, c]) => (
            <option key={k} value={k}>
              {c.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

/** Part of the page, with what's missing written right under it. */
const Spot = ({ say, children }: { say?: string | false; children: ReactNode }) => (
  <div data-missing={say ? '' : undefined} className={say ? 'scroll-mt-6 rounded-control outline-2 outline-offset-8 outline-alert' : ''}>
    {children}
    {say && (
      <p className="mt-2 flex items-start gap-2 font-semibold text-alert">
        <CircleAlert aria-hidden="true" size={20} className="mt-0.5 shrink-0" />
        {say}
      </p>
    )}
  </div>
);
/** Goes to the first thing that's missing. */
function goToMissing() {
  const place = document.querySelector<HTMLElement>('[data-missing]');
  place?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  place?.querySelector<HTMLElement>('input:not([type=radio]), select, input')?.focus({ preventScroll: true });
}
const placeNames: Record<Place, string> = { amount: 'the amount', category: 'what it was for', account: 'the account', to: 'where it went', shares: 'the split', on: 'the date' };

function Editor({ start, id, before, capture, repeat, onClose }: { start: FormStart; id?: string; before?: Group; capture?: Capture; repeat?: Draft['repeat']; onClose: () => void }) {
  const seen = capture?.payment;
  const books = useBooks();
  const [form, setForm] = useState<Form>(() => ({ ...usual(books), ...start }));
  const [amount, setAmount] = useState(capture?.payment.amountOr ? '' : text(form.paise));
  const [charge, setCharge] = useState(text(form.charge.paise));
  const [shares, setShares] = useState(() => form.shares.map((s) => ({ person: s.person, amount: text(s.paise) })));
  const [more, setMore] = useState(Boolean((id || capture || repeat) && (form.payee || form.note || form.pending)));
  const [every, setEvery] = useState<Repeat['every'] | ''>('');
  const [sure, setSure] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const family = useShare();
  const [shared, setShared] = useState(() => {
    if (!family) return false;
    if (id) return family.has(id);
    // Next month's rent is for the family again if the last one was.
    const again = repeat && books.repeats.get(repeat.id);
    return Boolean(again && [...books.groups].some(([k, g]) => family.has(k) && g.payee === again.payee && g.lines[0]!.category === again.lines[0]!.category));
  });
  const set = (change: Partial<Form>) => {
    setForm((f) => ({ ...f, ...change }));
    setSure(null);
  };
  const people = [...books.accounts].filter(([, a]) => a.kind === 'person' && !a.archived);

  const loose = (value: string) => parseRupees(value) ?? 0;
  const bad = (value: string) => Boolean(value.trim()) && parseRupees(value) === null;
  const gaps = missing({ ...form, paise: loose(amount), shares: shares.map((s) => ({ person: s.person, paise: loose(s.amount) })) });
  if (bad(amount)) gaps.amount = "Kosh can't read that amount. Type it like 249.50";
  if (form.type === 'out' && shares.some((s) => bad(s.amount))) gaps.shares = "Kosh can't read one of the parts. Type it like 249.50";
  const order = (['amount', 'category', 'account', 'to', 'shares', 'on'] as const).filter((p) => gaps[p]);
  const say = (place: Place) => tried && gaps[place];
  const names = order.map((p) => (p === 'category' && form.type === 'in' ? 'what kind of money it is' : placeNames[p]));
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];

  const read = (value: string, what: string) => {
    if (!value.trim()) return 0;
    const paise = parseRupees(value);
    if (paise === null) throw new Error(`${what} isn't a number Kosh can read. Type it like 249.50`);
    return paise;
  };

  const save = useMutation({
    mutationFn: async (warned: string | null) => {
      const full: Form = {
        ...form,
        paise: read(amount, 'The amount'),
        charge: { ...form.charge, paise: read(charge, 'The fee') },
        shares: shares.map((s) => ({ person: s.person, paise: read(s.amount, 'A part') })),
      };
      const group: Group = {
        on: full.on,
        at: before?.on === full.on ? before.at : seen?.on === full.on && seen.at ? seen.at : full.on === today() ? Date.now() : null,
        payee: full.payee.trim(),
        note: full.note.trim(),
        status: full.pending ? 'pending' : 'posted',
        refs: [...new Set([...(before?.refs ?? []), ...(seen?.refs ?? [])])].slice(0, 6),
        refundOf: before?.refundOf ?? null,
        lines: toLines(full),
      };
      const forFamily = Boolean(family && shared && full.type === 'out');
      if (forFamily && !family!.can(group)) throw new Error("Every part of this is someone else's, so there's nothing for the family book.");
      const settled = disturbs(books, before ?? null, group)[0]?.[1];
      const twin = before ? null : findTwin(books, group);
      // All of them at once: agreeing to one must not hide another.
      const warning = [
        seen && !seen.amountSure && !seen.amountOr && full.paise === seen.paise && `Kosh isn't sure it read the amount right. Is it ${formatPaise(full.paise)}?`,
        settled && `${books.accounts.get(settled.account)?.name} was matched with the bank up to ${dayName(settled.on)}. This changes that.`,
        twin && `This looks like one you already have: ${describe(books.groups.get(twin.id)!, books).title}, ${dayName(books.groups.get(twin.id)!.on)}.`,
      ].filter(Boolean).join(' ');
      if (warning && warned !== warning) {
        setSure(warning);
        return false;
      }
      // This time of a repeating payment, unless another device has already dealt with it.
      const due = repeat && books.repeats.get(repeat.id);
      const time = repeat && due?.nextOn === repeat.on ? { ...repeat, body: due } : null;
      if (repeat && !time) throw new Error('This one was already saved or skipped.');
      // If its date was moved back to a day already paid, that payment must stay.
      const lasting = time && timeId(time.id, time.on);
      const key = id ?? (lasting && !books.groups.has(lasting) ? lasting : newId());
      const more: Change[] = [];
      const less: Change[] = [];
      if (time) {
        more.push({ kind: 'repeat', id: time.id, body: moveOn(time.body, group) });
        less.push({ kind: 'repeat', id: time.id, body: time.body });
      } else if (every) {
        const made = newId();
        more.push({ kind: 'repeat', id: made, body: repeatOf(group, every) });
        less.push({ kind: 'repeat', id: made, body: null });
      }
      const account = full.type === 'in' || full.type === 'out' ? full.account : full.to;
      const was = balances(books).get(account) ?? 0;
      // The next payment from this account is then recognised by itself.
      const own = group.lines.length && seen ? (seen.direction === 'out' ? full.account : full.type === 'in' ? full.account : full.to) : '';
      const a = books.accounts.get(own);
      const learn = a && ['bank', 'card', 'wallet'].includes(a.kind) && !a.digits && seen?.digits ? [{ kind: 'account' as const, id: own, body: { ...a, digits: seen.digits } }] : [];
      const copied = family ? family.changes(key, forFamily ? group : null) : [];
      const back = unshare(copied);
      const all: Change[] = [{ kind: 'group', id: key, body: group }, ...learn, ...more];
      if (copied.length) await commitBoth(all, copied);
      else await commit(...all);
      if (capture) done(capture.id);
      const now = was + (group.status === 'posted' ? change(group, account) : 0) - (before?.status === 'posted' ? change(before, account) : 0);
      toast.set({
        text: `Saved. ${books.accounts.get(account)?.name}: ${formatPaise(now)}`,
        undo: () => {
          const undo: Change[] = [{ kind: 'group', id: key, body: before ?? null }, ...less];
          return copied.length ? commitBoth(undo, back) : commit(...undo);
        },
      });
      onClose();
      return true;
    },
  });

  if (!books.accounts.size) return <NoAccounts onClose={onClose} />;

  return (
    <SubPage title={capture ? (id ? 'Both halves of a transfer' : 'Check and save') : id ? 'Edit' : repeat ? 'Check and save' : 'Add'} onBack={onClose}>
      <form
        className="space-y-5"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (order.length) {
            flushSync(() => (setTried(true), setMore((m) => m || Boolean(gaps.on))));
            return goToMissing();
          }
          if (!save.isPending && !save.data) save.mutate(sure);
        }}
      >
        <Spot say={say('amount')}>
          <AmountField big label="Amount" value={amount} onChange={(e) => (setAmount(e.target.value), setSure(null))} autoFocus={!id && !capture} required />
        </Spot>
        {seen?.amountOr && (
          <Choices
            look="chips"
            label="Kosh isn't sure it read the amount right. Which is it?"
            value={amount}
            onChange={(v) => (setAmount(v), setSure(null))}
            options={[seen.amountOr, seen.paise].map((p) => [text(p), formatPaise(p)] as const)}
          />
        )}
        <Choices
          label="What happened"
          value={form.type}
          onChange={(type) => set({ type, category: '' })}
          options={[
            ['out', 'Spent'],
            ['in', 'Received'],
            ['move', 'Moved'],
          ]}
        />
        {form.type !== 'move' && (
          <Spot say={say('category')}>
            {form.type === 'out' ? (
              <CategoryPick key="out" kind="expense" label="What was it for?" value={form.category} onChange={(category) => set({ category })} />
            ) : (
              <CategoryPick key="in" kind="income" label="What kind of money is it?" value={form.category} onChange={(category) => set({ category })} />
            )}
          </Spot>
        )}
        <Spot say={say('account')}>
          <AccountSelect label={form.type === 'in' ? 'Into which account?' : 'From which account?'} value={form.account} onChange={(account) => set({ account })} />
        </Spot>
        {form.type === 'move' && (
          <Spot say={say('to')}>
            <AccountSelect label="To which account or person?" value={form.to} not={form.account} onChange={(to) => set({ to })} />
          </Spot>
        )}

        {form.type === 'out' && people.length > 0 && (
          <Spot say={say('shares')}>
            <fieldset className="space-y-3">
              <legend className="mb-2 font-semibold">Split</legend>
              {shares.map((s, i) => (
                <div key={i} className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <AccountSelect label="Person" value={s.person} only={['person']} onChange={(person) => setShares(shares.map((x, j) => (j === i ? { ...x, person } : x)))} />
                  </div>
                  <div className="w-28 shrink-0">
                    <AmountField label="Their part" value={s.amount} onChange={(e) => setShares(shares.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                  </div>
                  <button type="button" aria-label="Remove this part" className="grid h-14 w-10 shrink-0 place-items-center" onClick={() => setShares(shares.filter((_, j) => j !== i))}>
                    <X aria-hidden="true" size={20} />
                  </button>
                </div>
              ))}
              <div className="flex flex-wrap gap-x-5">
                <button type="button" className="inline-flex min-h-12 items-center gap-2 font-semibold" onClick={() => setShares([...shares, { person: '', amount: '' }])}>
                  <Plus aria-hidden="true" size={20} /> {shares.length ? 'Another person' : 'Someone owes me a part'}
                </button>
                {shares.length > 0 && (
                  <button
                    type="button"
                    className="min-h-12 font-semibold underline underline-offset-4"
                    onClick={() => {
                      const parts = splitEvenly(parseRupees(amount) ?? 0, shares.length + 1);
                      setShares(shares.map((s, i) => ({ ...s, amount: text(parts[i + 1]!) })));
                    }}
                  >
                    Split equally
                  </button>
                )}
              </div>
            </fieldset>
          </Spot>
        )}

        {family && form.type === 'out' && (
          <label className="flex min-h-16 cursor-pointer items-center gap-4 rounded-control bg-surface px-5 py-3 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
            <input type="checkbox" className="size-6 shrink-0 accent-action" checked={shared} onChange={(e) => setShared(e.target.checked)} />
            <span className="min-w-0">
              <span className="block font-semibold">Paid for the family</span>
              <span className="block text-sm text-muted">Also shows in {family.name}, as paid by you. Not your account or note.</span>
            </span>
          </label>
        )}

        {more ? (
          <div className="space-y-5">
            <Spot say={say('on')}>
              <Field label="Date" type="date" value={form.on} max="2099-12-31" onChange={(e) => set({ on: e.target.value })} required />
            </Spot>
            <Field label={form.type === 'in' ? 'Who from' : 'Shop or person'} value={form.payee} maxLength={120} autoComplete="off" onChange={(e) => set({ payee: e.target.value })} />
            {form.type === 'move' && (
              <div className="grid grid-cols-2 gap-3">
                <AmountField label="Fee or interest" value={charge} onChange={(e) => setCharge(e.target.value)} />
                <Select label="It is" value={form.charge.category} onChange={(e) => set({ charge: { ...form.charge, category: e.target.value } })}>
                  <option value="fees">A bank fee</option>
                  <option value="interest">Loan interest</option>
                </Select>
              </div>
            )}
            <Field label="Note" value={form.note} maxLength={500} autoComplete="off" onChange={(e) => set({ note: e.target.value })} />
            {!repeat && (
              <Select label={id ? 'Start repeating' : 'Repeats'} value={every} onChange={(e) => setEvery(e.target.value as Repeat['every'] | '')}>
                <option value="">No</option>
                <option value="week">Every week</option>
                <option value="month">Every month</option>
                <option value="year">Every year</option>
              </Select>
            )}
            <label className="flex min-h-12 items-center gap-3 font-semibold">
              <input type="checkbox" className="size-6 accent-action" checked={form.pending} onChange={(e) => set({ pending: e.target.checked })} />
              Still pending at the bank
            </label>
          </div>
        ) : (
          <button type="button" className="min-h-12 text-left font-semibold underline underline-offset-4" onClick={() => setMore(true)}>
            {dayName(form.on)}, {form.type === 'move' ? 'add a fee' : 'add a name'}, note or repeat
          </button>
        )}

        {isApp && !id && !capture && !repeat && (
          <Button look="quiet" className="w-full" onClick={() => void pickPicture().catch((err: Error) => toast.set({ text: err.message }))}>
            Read a screenshot
          </Button>
        )}
        {!id && !capture && !repeat && (
          <Link to="/paste" replace className="flex min-h-12 items-center font-semibold underline underline-offset-4">
            Paste payment text
          </Link>
        )}
        {capture && (
          <button type="button" className="block min-h-12 font-semibold underline underline-offset-4" onClick={() => (done(capture.id), onClose())}>
            Don't save this one
          </button>
        )}

        {/* Beside the button, which is always on screen, so nothing has to be looked for. */}
        <Bottom>
          <p role="alert" className="mb-2 rounded-control border border-alert p-4 font-semibold empty:hidden">
            {!order.length && sure}
          </p>
          <Problem error={order.length ? null : save.error} />
          {order.length > 0 && (tried || capture) && (
            <button type="button" className="mb-1 min-h-12 w-full text-left font-semibold underline underline-offset-4" onClick={() => (flushSync(() => setTried(true)), goToMissing())}>
              Still needed: {list}
            </button>
          )}
          <Button type="submit" busy={save.isPending} className="w-full">
            {sure ? 'Save anyway' : 'Save'}
          </Button>
        </Bottom>
      </form>
    </SubPage>
  );
}

const change = (g: Group, account: string) => g.lines.reduce((sum, l) => sum + (l.to === account ? l.paise : 0) - (l.from === account ? l.paise : 0), 0);

interface Revision {
  version: number;
  at: number;
  device: string;
  body: Group | null;
}
const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

function History({ id }: { id: string }) {
  const books = useBooks();
  const list = useQuery({ queryKey: ['history', id], queryFn: () => api<Revision[]>('GET', `${bookPath()}/records/${id}/history`), staleTime: 0 });
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Changes</h3>
      {list.isPending && <p className="text-muted">Loading changes</p>}
      <Problem error={list.error} />
      <ol className="space-y-2">
        {list.data?.map((r) => (
          <li key={r.version} className="text-sm">
            <span className="font-semibold">{r.version === 1 ? 'Added' : r.body ? 'Changed' : 'Deleted'}</span>
            {r.body && (
              <>
                {' '}
                as {describe(r.body, books).title}, <Money paise={r.body.lines.reduce((s, l) => s + l.paise, 0)} />
              </>
            )}
            <span className="block text-muted">
              {when.format(r.at)}, {r.device}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Payment({ id, onClose }: { id: string; onClose: () => void }) {
  const books = useBooks();
  const [history, setHistory] = useState(false);
  const [sure, setSure] = useState(false);
  const family = useShare();
  const copied = family?.has(id) ?? false;
  const live = books.groups.get(id);
  const [first] = useState(live);
  const act = useMutation({
    mutationFn: async (body: Group | null) => {
      const before = live!;
      const both = copied ? family!.changes(id, body) : [];
      const back = unshare(both);
      if (both.length) await commitBoth([{ kind: 'group', id, body }], both);
      else await commit({ kind: 'group', id, body });
      toast.set({ text: body ? 'Saved' : 'Deleted', undo: () => (both.length ? commitBoth([{ kind: 'group', id, body: before }], back) : commit({ kind: 'group', id, body: before })) });
      onClose();
    },
  });
  const share = useMutation({
    mutationFn: async () => {
      const both = family!.changes(id, copied ? null : live!);
      const back = unshare(both);
      await commitBoth([], both);
      toast.set({ text: copied ? `Taken out of ${family!.name}` : `Added to ${family!.name}`, undo: () => commitBoth([], back) });
    },
  });
  // Deleted here: it stays on screen until the page has left.
  const group = live ?? (act.isIdle ? undefined : first);
  if (!group)
    return (
      <SubPage title="Not here any more" onBack={onClose}>
        <p className="text-muted">This payment was deleted on another device.</p>
      </SubPage>
    );
  const form = fromGroup(group, (a) => books.accounts.get(a)?.kind === 'person');
  const d = describe(group, books);
  const settled = disturbs(books, group, null)[0]?.[1];
  const refunded = refundedSoFar(books, id);
  return (
    <SubPage title={d.title} onBack={onClose}>
      <div className="space-y-5">
        <div>
          <p className="text-4xl">
            <Money paise={d.paise} sign={d.kind === 'in'} />
          </p>
          <p className="mt-1 text-muted">
            {d.detail}. {dayName(group.on)}
            {group.status === 'pending' && ', pending'}
            {group.status === 'void' && ', failed'}
          </p>
          {group.note && <p className="mt-3">{group.note}</p>}
          {refunded > 0 && (
            <p className="mt-3 text-in">
              <Money paise={refunded} /> refunded
            </p>
          )}
          {copied && <p className="mt-3 font-semibold">Paid for the family. Also in {family!.name}.</p>}
          {group.refs.length > 0 && <p className="mt-3 text-sm text-muted">Reference {group.refs.join(', ')}</p>}
        </div>
        {group.lines.length > 1 && (
          <ul className="divide-y divide-line">
            {group.lines.map((l, i) => (
              <li key={i} className="flex min-h-12 items-center justify-between gap-4">
                <span>{l.to && l.from ? books.accounts.get(l.to)?.name : describe({ ...group, payee: '', lines: [l] }, books).title}</span>
                <Money paise={l.paise} />
              </li>
            ))}
          </ul>
        )}
        {history && <History id={id} />}
        <Problem error={act.error ?? share.error} />
        {sure ? (
          <div className="space-y-3">
            <p className="font-semibold">
              Delete this payment?{copied && ` It goes from ${family!.name} too.`}
              {settled && ` ${books.accounts.get(settled.account)?.name} was matched with the bank up to ${dayName(settled.on)}, and this changes that.`}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Button look="quiet" onClick={() => setSure(false)}>
                Keep it
              </Button>
              <Button look="danger" busy={act.isPending} onClick={() => act.mutate(null)}>
                Delete
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {group.status === 'pending' && (
              <>
                <Button busy={act.isPending} onClick={() => act.mutate({ ...group, status: 'posted' })}>
                  It went through
                </Button>
                <Button look="quiet" busy={act.isPending} onClick={() => act.mutate({ ...group, status: 'void' })}>
                  It failed
                </Button>
              </>
            )}
            {form && (
              <ButtonLink look="quiet" to="/entries/$id/edit" params={{ id }}>
                Edit
              </ButtonLink>
            )}
            {d.kind === 'out' && group.status === 'posted' && (
              <ButtonLink look="quiet" to="/entries/$id/refund" params={{ id }}>
                Refund
              </ButtonLink>
            )}
            {family && (copied || (d.kind === 'out' && group.status !== 'void' && family.can(group))) && (
              <Button look="quiet" className="col-span-2" busy={share.isPending} onClick={() => share.mutate()}>
                {copied ? `Take out of ${family.name}` : 'Paid for the family'}
              </Button>
            )}
            <Button look="quiet" aria-expanded={history} onClick={() => setHistory(!history)}>
              Changes
            </Button>
            <Button look="danger" onClick={() => setSure(true)}>
              Delete
            </Button>
          </div>
        )}
      </div>
    </SubPage>
  );
}

export function EditPayment({ id, onClose }: { id: string; onClose: () => void }) {
  const books = useBooks();
  const [group] = useState(books.groups.get(id));
  const form = group && fromGroup(group, (a) => books.accounts.get(a)?.kind === 'person');
  return form ? <Editor start={form} id={id} before={group} onClose={onClose} /> : <Navigate to="/entries/$id" params={{ id }} replace />;
}
export function RefundPayment({ id, onClose }: { id: string; onClose: () => void }) {
  const [group] = useState(useBooks().groups.get(id));
  return group?.lines.some((l) => l.from && !l.to) ? <Refund id={id} group={group} onClose={onClose} /> : <Navigate to="/entries/$id" params={{ id }} replace />;
}

/** Money coming back for something bought. It lowers that category instead of counting as income. */
function Refund({ id, group, onClose }: { id: string; group: Group; onClose: () => void }) {
  const books = useBooks();
  const own = group.lines.find((l) => l.from && !l.to)!;
  const left = Math.max(0, own.paise - refundedSoFar(books, id));
  const [amount, setAmount] = useState(text(left));
  const [on, setOn] = useState(today());
  const [account, setAccount] = useState(own.from!);
  const [sure, setSure] = useState(false);
  const family = useShare();
  const save = useMutation({
    mutationFn: async () => {
      const paise = parseRupees(amount);
      if (!paise) throw new Error('Enter an amount above zero');
      if (paise > left && !sure) return setSure(true);
      const key = newId();
      const lines = [{ from: null, to: account, paise, category: own.category, adjustment: false }];
      const body: Group = { on, at: null, payee: group.payee ? `Refund from ${group.payee}`.slice(0, 120) : 'Refund', note: '', status: 'posted', refs: [], refundOf: id, lines };
      const both = family?.has(id) ? family.changes(key, body) : [];
      const back = unshare(both);
      if (both.length) await commitBoth([{ kind: 'group', id: key, body }], both);
      else await commit({ kind: 'group', id: key, body });
      toast.set({ text: 'Saved', undo: () => (both.length ? commitBoth([{ kind: 'group', id: key, body: null }], back) : commit({ kind: 'group', id: key, body: null })) });
      onClose();
    },
  });
  return (
    <SubPage title="Refund" onBack={onClose}>
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
        <AmountField big label="Amount refunded" value={amount} onChange={(e) => (setAmount(e.target.value), setSure(false))} required />
        <AccountSelect label="Into" value={account} onChange={setAccount} />
        <Field label="Date" type="date" value={on} onChange={(e) => setOn(e.target.value)} required />
        <p role="alert" className="font-semibold empty:hidden">
          {sure && 'That is more than you paid.'}
        </p>
        <Problem error={save.error} />
        <Button type="submit" className="w-full" busy={save.isPending}>
          {sure ? 'Save anyway' : 'Save'}
        </Button>
      </form>
    </SubPage>
  );
}
