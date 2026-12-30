import { accountUsed, balances, formatPaise, newId, parseRupees, type Account, type AccountKind } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { commit, useBooks } from '../lib/books';
import { toast } from '../lib/ui-state';
import { kindNames, today } from '../lib/words';
import { AmountField, Choices, Select } from './controls';
import { noteColours, type NoteColour } from './Note';
import { Button, Field, Problem, SubPage } from './ui';

const colours: Record<NoteColour, string> = { 10: 'Brown', 20: 'Lime', 50: 'Teal', 100: 'Lavender', 200: 'Marigold', 500: 'Stone', 2000: 'Magenta' };
const owes = (kind: AccountKind) => kind === 'card' || kind === 'loan';

export function AccountForm({ id, kind: first = 'bank', onClose }: { id?: string; kind?: AccountKind; onClose: () => void }) {
  const books = useBooks();
  const [old] = useState(id ? books.accounts.get(id) : undefined);
  const [kind, setKind] = useState<AccountKind>(old?.kind ?? first);
  const [note, setNote] = useState<NoteColour>(() => {
    const used = [...books.accounts.values()].map((a) => a.note);
    const order: NoteColour[] = [200, 50, 2000, 100, 500, 20, 10];
    return old?.note ?? order.find((n) => !used.includes(n)) ?? order[used.length % 7]!;
  });
  // For a person: who owes whom. For the rest it follows from the kind.
  const [minus, setMinus] = useState((old?.openingPaise ?? 0) < 0);
  const [ending, setEnding] = useState(false);

  const save = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      const money = (key: string) => {
        if (!v[key]?.trim()) return null;
        const paise = parseRupees(v[key]);
        if (paise === null) throw new Error("That amount isn't a number Kosh can read. Type it like 1,250.50");
        return paise;
      };
      const opening = money('opening') ?? 0;
      const negative = kind === 'person' || kind === 'bank' ? minus : owes(kind);
      const number = (key: string) => (v[key] ? Number(v[key]) : null);
      const body: Account = {
        name: v.name!,
        kind,
        digits: v.digits?.trim() || null,
        note,
        openingPaise: negative && opening ? -opening : opening,
        openingOn: v.openingOn ?? old?.openingOn ?? today(),
        limitPaise: kind === 'card' ? money('limit') || null : null,
        statementDay: kind === 'card' ? number('statementDay') : null,
        dueDay: kind === 'card' ? number('dueDay') : null,
        archived: old?.archived ?? false,
      };
      await commit({ kind: 'account', id: id ?? newId(), body });
      toast.set({ text: old ? 'Saved' : `${body.name} added` });
      onClose();
    },
  });
  const end = useMutation({
    mutationFn: async () => {
      const used = accountUsed(id!, books);
      const left = balances(books).get(id!) ?? 0;
      if (used && !old!.archived && left !== 0) throw new Error(`${old!.name} still has ${formatPaise(left)}. Move it or correct the balance first.`);
      await commit({ kind: 'account', id: id!, body: used ? { ...old!, archived: !old!.archived } : null });
      toast.set({ text: used ? (old!.archived ? 'Back in use' : 'Archived') : 'Deleted', undo: () => commit({ kind: 'account', id: id!, body: old! }) });
      onClose();
    },
  });

  const ask = kind === 'person' ? 'How much, before today' : owes(kind) ? 'You owe now' : 'Balance now';
  return (
    <SubPage title={old ? `Edit ${old.name}` : kind === 'person' ? 'Add a person' : 'Add an account'} onBack={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          save.mutate(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
        }}
      >
        {!old && first !== 'person' && (
          <Select label="Type" value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
            {(Object.keys(kindNames) as AccountKind[]).filter((k) => k !== 'person').map((k) => (
              <option key={k} value={k}>
                {kindNames[k]}
              </option>
            ))}
          </Select>
        )}
        <Field label="Name" name="name" defaultValue={old?.name} maxLength={80} autoComplete="off" required placeholder={{ bank: 'HDFC', card: 'ICICI Amazon Pay', cash: 'Cash', wallet: 'UPI Lite', person: 'Aman', loan: 'Home loan', asset: 'Mutual funds' }[kind]} />
        {(kind === 'person' || kind === 'bank') && (minus || kind === 'person') && (
          <Choices
            label="Who owes"
            value={minus ? 'minus' : 'plus'}
            onChange={(v) => setMinus(v === 'minus')}
            options={kind === 'person' ? [['plus', 'They owe me'], ['minus', 'I owe them']] : [['plus', 'In credit'], ['minus', 'Overdrawn']]}
          />
        )}
        <AmountField label={old ? 'Starting balance' : ask} name="opening" defaultValue={old?.openingPaise ? String(Math.abs(old.openingPaise) / 100) : ''} />
        {old ? (
          <Field label="Start date" name="openingOn" type="date" defaultValue={old.openingOn} required hint="Payments can't be older than this. The starting balance is from the morning of this day." />
        ) : (
          <p className="text-sm text-muted">Everything up to now is inside this amount, so add only new payments from here.</p>
        )}
        {(kind === 'bank' || kind === 'card') && <Field label="Last 4 digits" name="digits" defaultValue={old?.digits ?? ''} inputMode="numeric" pattern="\d{2,6}" maxLength={6} autoComplete="off" hint="Only these. They help tell your accounts apart." />}
        {kind === 'card' && (
          <>
            <AmountField label="Credit limit" name="limit" defaultValue={old?.limitPaise ? String(old.limitPaise / 100) : ''} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Statement day" name="statementDay" type="number" min={1} max={31} defaultValue={old?.statementDay ?? ''} />
              <Field label="Due day" name="dueDay" type="number" min={1} max={31} defaultValue={old?.dueDay ?? ''} />
            </div>
          </>
        )}
        {kind !== 'person' && (
          <fieldset>
            <legend className="mb-2 font-semibold">Note colour</legend>
            <div className="flex flex-wrap gap-2">
              {([200, 50, 2000, 100, 500, 20, 10] as const).map((n) => (
                <label key={n} className="grid size-12 cursor-pointer place-items-center rounded-full border-3 border-transparent has-checked:border-ink has-focus-visible:outline-3 has-focus-visible:outline-ink">
                  <input type="radio" name="colour" className="sr-only" checked={note === n} onChange={() => setNote(n)} />
                  <span className="sr-only">{colours[n]}</span>
                  <span aria-hidden="true" className="size-8 rounded-full" style={{ background: noteColours[n][2] }} />
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Problem error={save.error ?? end.error} />
        <Button type="submit" className="w-full" busy={save.isPending}>
          {old ? 'Save' : 'Add'}
        </Button>
        {old &&
          (ending ? (
            <div className="grid grid-cols-2 gap-3">
              <Button look="quiet" onClick={() => setEnding(false)}>
                Keep it
              </Button>
              <Button look="danger" busy={end.isPending} onClick={() => end.mutate()}>
                {!accountUsed(id!, books) ? 'Delete' : old.archived ? 'Use again' : 'Archive'}
              </Button>
            </div>
          ) : (
            <Button look="quiet" className="w-full" onClick={() => setEnding(true)}>
              {!accountUsed(id!, books) ? 'Delete' : old.archived ? 'Use again' : 'Archive'}
            </Button>
          ))}
      </form>
    </SubPage>
  );
}
