import { categoryOf, type Books } from './books';
import { formatPaise } from './money';

/** Quotes a cell, and stops a spreadsheet from running text such as "=HYPERLINK(...)" as a formula. */
const cell = (text: string) => `"${(/^[\s]*[=+\-@]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
const plain = (paise: number) => (paise / 100).toFixed(2);

/** Every payment, one row per line, for Excel or Google Sheets. */
export function toCsv(books: Books): string {
  const name = (id: string | null) => (id ? (books.accounts.get(id)?.name ?? '') : '');
  const rows = [...books.groups]
    .sort(([, a], [, b]) => (a.on < b.on ? -1 : a.on > b.on ? 1 : (a.at ?? 0) - (b.at ?? 0)))
    .flatMap(([id, g]) =>
      g.lines.map((l) => {
        const type = l.adjustment ? 'Correction' : l.from && l.to ? 'Moved' : categoryOf(books, l.category ?? '')?.kind === 'income' ? 'Income' : l.to ? 'Refund' : 'Spending';
        const text = [name(l.from), name(l.to), l.category ? (categoryOf(books, l.category)?.name ?? '') : '', type, g.payee, g.note, g.status, g.refs.join(' '), id];
        return [g.on, plain(l.paise), ...text.map(cell)].join(',');
      }),
    );
  // The mark at the start tells Excel the file is UTF-8, so ₹ and Hindi names survive.
  return `\uFEFF${['Date,Amount,From,To,Category,Type,Payee,Note,Status,References,Payment', ...rows].join('\r\n')}\r\n`;
}

/** Everything, exactly as stored, except saved cards: these files aren't locked. */
export const toJson = (books: Books, at: number) =>
  JSON.stringify(
    {
      kosh: 1,
      exportedAt: new Date(at).toISOString(),
      amounts: `Whole paise: 12345 is ${formatPaise(12345)}`,
      accounts: Object.fromEntries(books.accounts),
      categories: Object.fromEntries(books.categories),
      payments: Object.fromEntries(books.groups),
      repeats: Object.fromEntries(books.repeats),
      budgets: Object.fromEntries(books.budgets),
      matched: Object.fromEntries(books.checkpoints),
    },
    null,
    1,
  );
