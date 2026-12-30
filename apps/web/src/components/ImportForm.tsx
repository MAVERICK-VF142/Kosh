import {
  balances, builtInCategories, guessColumns, matchStatement, newId, readStatement, rememberedCategory, shopIn,
  type Books, type Change, type Columns, type StatementLine, type Table,
} from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { commit, useBooks } from '../lib/books';
import { readStatementFile } from '../lib/statement-file';
import { toast } from '../lib/ui-state';
import { dayName, plainDay, today } from '../lib/words';
import { Select } from './controls';
import { Money } from './Money';
import { Bottom, Button, Field, Problem, SubPage } from './ui';

/**
 * What a new line becomes: "c:food" is a category, "a:<id>" a move to or from that account, "fix" a
 * change to the balance only (the other side was before Kosh), "skip" nothing. */
type Choice = string;

function firstChoice(books: Books, account: string, l: StatementLine): Choice {
  if (/\b(atm|cash wdl|cash withdrawal|nwd|atw)\b/i.test(l.text)) {
    const cash = [...books.accounts].filter(([id, a]) => a.kind === 'cash' && !a.archived && id !== account);
    // Cash taken out before Cash starts in Kosh is already inside its starting balance.
    if (cash.length === 1) return cash[0]![1].openingOn <= l.on ? `a:${cash[0]![0]}` : 'fix';
  }
  const kind = l.paise < 0 ? 'expense' : 'income';
  const shop = shopIn(l.text);
  return `c:${rememberedCategory(books, shop, kind) ?? rememberedCategory(books, l.text, kind) ?? (l.paise < 0 ? 'other' : 'other-income')}`;
}

function PickColumns({ table, onPick }: { table: Table; onPick: (c: Columns) => void }) {
  const [c, setC] = useState({ date: '', text: '', out: '', in: '', amount: '' });
  const widest = table.reduce((a, b) => (b.length > a.length ? b : a), []);
  const samples = widest.map((_, i) => table.map((r) => r[i] ?? '').filter(Boolean).slice(-3)[0] ?? '');
  const n = (v: string) => (v === '' ? null : Number(v));
  const pick = (key: keyof typeof c, label: string) => (
    <Select label={label} value={c[key]} onChange={(e) => setC({ ...c, [key]: e.target.value })}>
      <option value="">None</option>
      {samples.map((s, i) => (
        <option key={i} value={i}>
          {i + 1}: {s.slice(0, 30)}
        </option>
      ))}
    </Select>
  );
  const ok = c.date && c.text && ((c.out && c.in) || c.amount);
  return (
    <div className="space-y-5">
      <p className="text-muted">Kosh couldn't tell the columns apart. Which one is which?</p>
      {pick('date', 'Date')}
      {pick('text', 'Description')}
      {pick('out', 'Money out')}
      {pick('in', 'Money in')}
      {!(c.out && c.in) && pick('amount', 'Or one amount for both')}
      <Button
        className="w-full"
        disabled={!ok}
        onClick={() => {
          const pair = Boolean(c.out && c.in);
          onPick({ header: -1, date: Number(c.date), text: Number(c.text), out: pair ? n(c.out) : null, in: pair ? n(c.in) : null, amount: pair ? null : n(c.amount), side: null, balance: null, ref: null });
        }}
      >
        Use these
      </Button>
    </div>
  );
}

function Review({ id, table, columns, onClose }: { id: string; table: Table; columns: Columns; onClose: () => void }) {
  const books = useBooks();
  const account = books.accounts.get(id)!;
  const statement = useMemo(() => readStatement(table, columns, account.kind === 'card'), [table, columns, account.kind]);
  const { lines, unread, adds } = statement;
  const early = lines.filter((l) => l.on < account.openingOn).length;
  const have = useMemo(() => matchStatement(books, id, lines), [books, id, lines]);
  const fresh = useMemo(() => lines.map((l, i) => [i, l] as const).filter(([i, l]) => !have.has(i) && l.on >= account.openingOn), [lines, have, account.openingOn]);
  const [chosen, setChosen] = useState<Record<number, Choice>>({});
  const choice = (i: number, l: StatementLine) => chosen[i] ?? firstChoice(books, id, l);
  const kept = fresh.filter(([i, l]) => choice(i, l) !== 'skip');

  const last = lines.at(-1);
  const comparable = last && last.balance !== null && account.kind !== 'card' && last.on >= account.openingOn;
  const after = comparable ? (balances(books, last.on).get(id) ?? 0) + kept.reduce((sum, [, l]) => sum + l.paise, 0) : 0;
  const gap = comparable ? after - last.balance! : null;

  const save = useMutation({
    mutationFn: async () => {
      const changes: Change[] = kept.map(([i, l]) => {
        const picked = choice(i, l);
        const other = picked.startsWith('a:') ? picked.slice(2) : null;
        const [from, to] = l.paise < 0 ? [id, other] : [other, id];
        return {
          kind: 'group',
          id: newId(),
          body: {
            on: l.on, at: null, payee: shopIn(l.text), note: l.text.slice(0, 500), status: 'posted', refs: l.refs, refundOf: null,
            lines: [{ from, to, paise: Math.abs(l.paise), category: picked.startsWith('c:') ? picked.slice(2) : null, adjustment: picked === 'fix' }],
          },
        };
      });
      const undo: Change[] = changes.map((c) => ({ kind: 'group', id: c.id, body: null }));
      if (gap === 0 && last && last.on < today()) {
        const checkpoint = newId();
        changes.push({ kind: 'checkpoint', id: checkpoint, body: { account: id, on: last.on, bankPaise: last.balance! } });
        undo.unshift({ kind: 'checkpoint', id: checkpoint, body: null });
      }
      await commit(...changes);
      toast.set({ text: `${kept.length} added`, undo: () => commit(...undo) });
      onClose();
    },
  });

  if (!last) return <p className="text-muted">There are no payments in that file, or its columns are in an order Kosh doesn't know.</p>;
  const others = [...books.accounts].filter(([other, a]) => other !== id && !a.archived);
  return (
    <div className="space-y-5">
      <p>
        {plainDay(lines[0]!.on)} to {plainDay(last.on)}. {have.size} already in Kosh, <strong>{fresh.length} new</strong>.
        {early > 0 && ` ${early} from before ${account.name} starts in Kosh are left out.`}
      </p>
      {adds === false && <p className="rounded-control border border-alert p-4 font-semibold">The balances in this file don't follow from its amounts. A row may be missing or read wrong, so check the amounts below.</p>}
      {unread.length > 0 && <p className="rounded-control border border-alert p-4 font-semibold">Kosh couldn't read {unread.length === 1 ? 'row' : 'rows'} {unread.slice(0, 10).join(', ')}. Add {unread.length === 1 ? 'it' : 'them'} by hand.</p>}
      <ul className="divide-y divide-line">
        {fresh.map(([i, l]) => (
          <li key={i} className="space-y-1 py-3">
            <p className="flex justify-between gap-4 font-semibold">
              <span className="min-w-0 truncate">{shopIn(l.text)}</span>
              <Money paise={l.paise} sign className={`shrink-0 ${l.paise > 0 ? 'text-in' : ''}`} />
            </p>
            <div className="flex items-center justify-between gap-4 text-sm text-muted">
              {dayName(l.on)}
              <select aria-label={`What was ${shopIn(l.text)}?`} value={choice(i, l)} onChange={(e) => setChosen({ ...chosen, [i]: e.target.value })} className="min-h-12 max-w-52 rounded-control border border-edge bg-ground px-3 text-base text-ink">
                <optgroup label={l.paise < 0 ? 'Spent on' : 'Received as'}>
                  {/* Refunds come in, so money in can also belong to a spending category. */}
                  {[...Object.entries(builtInCategories), ...books.categories]
                    .filter(([, c]) => !c.archived && (l.paise > 0 || c.kind === 'expense'))
                    .sort(([, a], [, b]) => (l.paise > 0 ? Number(a.kind === 'expense') - Number(b.kind === 'expense') : 0))
                    .map(([k, c]) => (
                      <option key={k} value={`c:${k}`}>
                        {l.paise > 0 && c.kind === 'expense' ? `Refund: ${c.name}` : c.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label={l.paise < 0 ? 'Moved to' : 'Moved from'}>
                  {others.filter(([, a]) => a.openingOn <= l.on).map(([other, a]) => (
                    <option key={other} value={`a:${other}`}>
                      {a.name}
                    </option>
                  ))}
                </optgroup>
                <option value="fix">{l.paise < 0 ? "Don't count as spending" : "Don't count as income"}</option>
                <option value="skip">Leave out</option>
              </select>
            </div>
          </li>
        ))}
      </ul>
      {gap !== null && (
        <p role="status" className="font-semibold">
          {gap === 0 ? `After this, ${account.name} matches the bank on ${plainDay(last.on)}.` : <>After this, Kosh and the bank differ by <Money paise={Math.abs(gap)} /> on {plainDay(last.on)}.</>}
        </p>
      )}
      <Problem error={save.error} />
      <Bottom>
        <Button className="w-full" busy={save.isPending} disabled={!kept.length && gap !== 0} onClick={() => save.mutate()}>
          {kept.length ? `Add ${kept.length}` : 'Mark as matched'}
        </Button>
      </Bottom>
    </div>
  );
}

export function ImportForm({ id, onClose }: { id: string; onClose: () => void }) {
  const account = useBooks().accounts.get(id)!;
  const [file, setFile] = useState<File | null>(null);
  const [table, setTable] = useState<Table | null>(null);
  const [columns, setColumns] = useState<Columns | null>(null);
  const read = useMutation({
    mutationFn: ({ from, password }: { from: File; password?: string }) => readStatementFile(from, password),
    onSuccess: (t) => {
      setTable(t);
      setColumns(guessColumns(t));
    },
  });
  // By name: the PDF code, with its error class, is only loaded when needed.
  const locked = read.error?.name === 'Locked' || (read.isPending && Boolean(read.variables.password));
  const pdf = file?.name.toLowerCase().endsWith('.pdf');
  return (
    <SubPage title={`${account.name} statement`} onBack={onClose}>
      {!table ? (
        <div className="space-y-5">
          <p className="text-muted">Choose the statement from your bank: Excel, CSV or PDF. It's read on this device and the file isn't sent anywhere.</p>
          {locked && file && (
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                read.mutate({ from: file, password: String(new FormData(e.currentTarget).get('password')) });
              }}
            >
              <Field label="Password of this file" name="password" type="password" autoComplete="off" required hint="Your bank's email says what it is. Kosh doesn't keep it." />
              <Problem error={read.error} />
              <Button type="submit" className="w-full" busy={read.isPending}>
                Open the file
              </Button>
            </form>
          )}
          <label className={`flex min-h-14 cursor-pointer items-center justify-center rounded-control px-6 font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${locked ? 'border border-edge' : 'bg-action text-on-action'}`}>
            {read.isPending && !locked ? 'Reading' : locked ? 'Choose another file' : 'Choose a file'}
            <input
              type="file"
              className="sr-only"
              onChange={(e) => {
                const from = e.target.files?.[0];
                if (!from) return;
                setFile(from);
                read.mutate({ from });
              }}
            />
          </label>
          {!locked && <Problem error={read.error} />}
        </div>
      ) : columns ? (
        <>
          {pdf && <p className="mb-5 rounded-control border border-edge p-4">A PDF is harder to read than Excel or CSV. Check these against the statement, and look for any that are missing.</p>}
          <Review id={id} table={table} columns={columns} onClose={onClose} />
        </>
      ) : (
        <PickColumns table={table} onPick={setColumns} />
      )}
    </SubPage>
  );
}
