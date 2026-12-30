import { addDays, balances, effectOn, newId, parseRupees, type Change } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { commit, useBooks } from '../lib/books';
import { matching, toast } from '../lib/ui-state';
import { dayName, today } from '../lib/words';
import { AmountField } from './controls';
import { EntryList } from './EntryList';
import { Money } from './Money';
import { Button, Field, Problem, SubPage } from './ui';

/** "What does the bank say?" Finds the difference, helps explain it, and marks the day as settled. */
export function MatchForm({ id, onClose }: { id: string; onClose: () => void }) {
  const books = useBooks();
  const account = books.accounts.get(id)!;
  const owed = account.kind === 'card' || account.kind === 'loan';
  const cash = account.kind === 'cash';
  const [kept] = useState(() => (matching.get()?.id === id ? matching.get() : null));
  useEffect(() => matching.set(null), []);
  const [on, setOn] = useState(kept?.on ?? today());
  const [typed, setTyped] = useState(kept?.typed ?? '');
  const [below, setBelow] = useState(kept?.below ?? false);
  const read = parseRupees(typed);
  const bank = read === null ? null : owed || below ? -read : read;
  const kosh = balances(books, on).get(id) ?? 0;
  const gap = bank === null ? null : bank - kosh;

  const inRange = [...books.groups].filter(([, g]) => g.on <= on);
  const guilty = gap
    ? [
        ...inRange.filter(([, g]) => g.status === 'pending' && effectOn(g, id) === gap),
        ...inRange.filter(([, g]) => g.status === 'posted' && effectOn(g, id) === -gap),
      ].slice(0, 5)
    : [];
  const save = useMutation({
    mutationFn: async (correct: boolean) => {
      if (bank === null) throw new Error('Enter the balance the bank shows');
      const fix = newId();
      const paise = Math.abs(gap!);
      const changes: Change[] = [];
      if (correct) {
        const lines = [{ from: gap! < 0 ? id : null, to: gap! > 0 ? id : null, paise, category: null, adjustment: true }];
        changes.push({ kind: 'group', id: fix, body: { on, at: null, payee: '', note: `Corrected to match ${dayName(on)}`, status: 'posted', refs: [], refundOf: null, lines } });
      }
      // Today isn't over: settle up to yesterday, or the next cup of tea would look like a mistake.
      const until = on === today() ? addDays(on, -1) : on;
      const bankPaise = until === on ? bank : (balances(books, until).get(id) ?? 0);
      changes.push({ kind: 'checkpoint', id: newId(), body: { account: id, on: until, bankPaise } });
      await commit(...changes);
      toast.set({ text: cash ? 'Cash counted' : `${account.name} matches the bank` });
      onClose();
    },
  });
  return (
    <SubPage title={cash ? 'Count your cash' : `Match ${account.name}`} onBack={onClose}>
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), gap === 0 && save.mutate(false))}>
        <Field label={cash ? 'Counted on' : 'At the end of'} type="date" value={on} min={account.openingOn} max={today()} onChange={(e) => setOn(e.target.value)} required />
        <AmountField label={cash ? 'You have' : owed ? 'The bank says you owe' : 'The bank says'} value={typed} onChange={(e) => setTyped(e.target.value)} required />
        {account.kind === 'bank' && (
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" className="size-6 accent-action" checked={below} onChange={(e) => setBelow(e.target.checked)} />
            It's below zero
          </label>
        )}
        <dl className="space-y-1">
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Kosh says</dt>
            <dd>
              <Money paise={owed ? -kosh : kosh} />
            </dd>
          </div>
          {gap !== null && (
            <div className="flex justify-between gap-4 font-semibold" role="status">
              <dt>{gap === 0 ? 'They match' : 'Difference'}</dt>
              <dd>{gap !== 0 && <Money paise={Math.abs(gap)} />}</dd>
            </div>
          )}
        </dl>
        {gap !== null && gap !== 0 && (
          <div className="space-y-3">
            {guilty.length > 0 ? (
              <>
                <p>{guilty.length === 1 ? 'This one is exactly the difference. Is it wrong, doubled or still pending?' : 'Each of these is exactly the difference. Is one wrong or doubled?'}</p>
                <div onClickCapture={() => matching.set({ id, on, typed, below })}>
                  <EntryList entries={guilty} books={books} />
                </div>
              </>
            ) : (
              <p className="text-muted">
                {gap % 900 === 0 ? 'Differences like this often come from two digits swapped, such as 540 for 450. ' : ''}
                Look for a payment that is missing or was entered twice.
              </p>
            )}
            <Button look="quiet" className="w-full" busy={save.isPending} onClick={() => save.mutate(true)}>
              Correct the balance in Kosh
            </Button>
            <p className="text-sm text-muted">A correction shows in Activity. It doesn't count as spending or income.</p>
          </div>
        )}
        <Problem error={save.error} />
        {gap === 0 && (
          <Button type="submit" className="w-full" busy={save.isPending}>
            Mark as matched
          </Button>
        )}
      </form>
    </SubPage>
  );
}
