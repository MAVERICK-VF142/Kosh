import { categoryOf, effectOn, type Books } from './books';
import { daysBetween, isDay, type Day } from './dates';
import type { Group } from './records';

/** A row of a statement file, as text. Dates from Excel arrive as "2026-12-31". */
export type Table = string[][];

/** CSV as banks write it: quotes, or tabs or semicolons instead of commas. */
export function parseCsv(input: string): Table {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const sample = text.slice(0, 5000);
  const by = [',', '\t', ';', '|'].map((c) => [c, sample.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: Table = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i]!;
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (c === by || c === '\n') {
      row.push(cell.trim());
      cell = '';
      if (c === '\n') {
        rows.push(row);
        row = [];
      }
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows.filter((r) => r.some(Boolean));
}

/** Which column holds what. `amount` is for files with one amount column and a Dr/Cr or a sign. */
export interface Columns {
  header: number;
  date: number;
  text: number;
  out: number | null;
  in: number | null;
  amount: number | null;
  /** "Dr"/"Cr" beside a single amount. */
  side: number | null;
  balance: number | null;
  ref: number | null;
}

const names: Record<Exclude<keyof Columns, 'header'>, RegExp> = {
  date: /^(txn|tran(saction)?|trans|posting|post)?\.?\s*date\b/i,
  text: /narration|description|particulars|details|remarks|merchant/i,
  out: /withdraw|debit|\bdr\b|paid out|money out/i,
  in: /deposit|credit|\bcr\b|paid in|money in/i,
  amount: /amount/i,
  side: /^(dr\s*\/\s*cr|cr\s*\/\s*dr|type|debit\s*\/\s*credit|transaction type|d\s*\/\s*c)\b/i,
  balance: /balance/i,
  ref: /ref|chq|cheque|utr|transaction id/i,
};

/** Finds the heading row. Null when there's none: the person then picks the columns. */
export function guessColumns(table: Table): Columns | null {
  for (const [header, row] of table.slice(0, 60).entries()) {
    const taken = new Set<number>();
    const find = (key: keyof typeof names) => {
      const i = row.findIndex((c, at) => !taken.has(at) && c.length < 60 && names[key].test(c));
      if (i < 0) return null;
      taken.add(i);
      return i;
    };
    // Side and balance first: "Dr / Cr" also looks like a debit column.
    const [side, balance, date, out, into] = [find('side'), find('balance'), find('date'), find('out'), find('in')];
    const [amount, text, ref] = [find('amount'), find('text'), find('ref')];
    if (date === null || text === null || !((out !== null && into !== null) || amount !== null)) continue;
    const pair = out !== null && into !== null;
    return { header, date, text, out: pair ? out : null, in: pair ? into : null, amount: pair ? null : amount, side: pair ? null : side, balance, ref };
  }
  return null;
}

export interface StatementLine {
  on: Day;
  text: string;
  /** Plus is money in. */
  paise: number;
  /** After this line, by the bank. */
  balance: number | null;
  refs: string[];
}
export interface Statement {
  /** Oldest first. */
  lines: StatementLine[];
  /** Rows with a date that couldn't be read, by their place in the file. Never dropped silently. */
  unread: number[];
  /** Whether each balance follows from the one before (the first has none before it). Null without balances. */
  adds: boolean | null;
}

/** "1,234.50 Cr", "(500.00)", "-500". Null for an empty or unreadable cell. */
function readMoney(cell: string): number | null {
  const m = /^\(?\s*([-+−])?\s*(?:₹|rs\.?|inr)?\s*([-−])?\s*(\d[\d,]*)(?:\.(\d+))?\s*\)?\s*(dr|cr)?\.?\s*\)?$/i.exec(cell.trim());
  if (!m) return null;
  // Excel can store 249.1 as 249.10000000000002, so round what's past two places.
  const paise = Number(m[3]!.replaceAll(',', '')) * 100 + Math.round(Number(`0.${m[4] ?? '0'}`) * 100);
  const minus = m[1] === '-' || m[1] === '−' || m[2] !== undefined || cell.trim().startsWith('(') || m[5]?.toLowerCase() === 'dr';
  return minus ? -paise : paise;
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function readDate(cell: string, monthFirst: boolean): Day | null {
  const text = cell.trim();
  const make = (y: string, m: number, d: number) => {
    const day = `${y.length === 2 ? `20${y}` : y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return isDay(day) ? day : null;
  };
  let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(text);
  if (m) return make(m[1]!, Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d\d)(?!\d)/.exec(text);
  if (m) return monthFirst ? make(m[3]!, Number(m[1]), Number(m[2])) : make(m[3]!, Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})[\s/-]*([a-z]{3})[a-z]*[\s,/-]*(\d{4}|\d\d)(?!\d)/i.exec(text);
  return m ? make(m[3]!, months.indexOf(m[2]!.toLowerCase()) + 1, Number(m[1])) : null;
}

/** `card`: on a card statement a plain amount is spending. */
export function readStatement(table: Table, c: Columns, card: boolean): Statement {
  const rows = table.map((r, i) => [r, i] as const).slice(c.header + 1);
  const cell = (r: string[], i: number | null) => (i === null ? '' : (r[i] ?? ''));
  // Day first, unless the file proves otherwise.
  const parts = rows.flatMap(([r]) => /^(\d{1,2})[/.-](\d{1,2})[/.-]\d/.exec(cell(r, c.date))?.slice(1, 3).map(Number) ?? []);
  const monthFirst = parts.some((n, i) => i % 2 === 1 && n > 12) && !parts.some((n, i) => i % 2 === 0 && n > 12);

  const unread: number[] = [];
  const lines: StatementLine[] = [];
  for (const [r, i] of rows) {
    if (!/\d/.test(cell(r, c.date))) continue; // headings, totals and notes
    const on = readDate(cell(r, c.date), monthFirst);
    let paise: number | null = null;
    if (c.amount !== null) {
      const raw = readMoney(cell(r, c.amount));
      const side = `${cell(r, c.side)} ${cell(r, c.amount)}`;
      const said = /\bcr\b|credit|deposit/i.test(side) ? 1 : /\bdr\b|debit|withdraw/i.test(side) ? -1 : 0;
      if (raw !== null) paise = said ? said * Math.abs(raw) : card ? -raw : raw;
    } else {
      const [out, into] = [readMoney(cell(r, c.out)) ?? 0, readMoney(cell(r, c.in)) ?? 0];
      if (out || into) paise = Math.abs(into) - Math.abs(out);
    }
    if (!on || !paise) {
      // "Opening balance" rows have a date and no amount: nothing is lost by passing them.
      if (!on || /\d/.test(`${cell(r, c.amount)}${cell(r, c.out)}${cell(r, c.in)}`.replace(/\b0+(\.0+)?\b/g, ''))) unread.push(i + 1);
      continue;
    }
    const text = cell(r, c.text).replace(/\s+/g, ' ');
    const refs = [...new Set(`${text} ${cell(r, c.ref)}`.match(/(?<!\d)\d{12}(?!\d)/g) ?? [])].slice(0, 6);
    lines.push({ on, text, paise, balance: readMoney(cell(r, c.balance)), refs });
  }
  const follows = (list: StatementLine[]) =>
    list.every((l, i) => {
      const before = list[i - 1];
      return !before || before.balance === null || l.balance === null || before.balance + l.paise === l.balance;
    });
  const newestFirst = lines.length > 1 && (lines[0]!.on > lines.at(-1)!.on || (lines[0]!.on === lines.at(-1)!.on && !follows(lines) && follows([...lines].reverse())));
  if (newestFirst) lines.reverse();
  const known = lines.length > 1 && lines.every((l) => l.balance !== null);
  return { lines, unread, adds: known ? follows(lines) : null };
}

/** Lines already in Kosh, by their place in the statement. Each payment answers for one line at most. */
export function matchStatement(books: Books, account: string, lines: readonly StatementLine[]): Map<number, string> {
  const free = new Map([...books.groups].filter(([, g]) => g.status !== 'void' && effectOn(g, account) !== 0));
  const found = new Map<number, string>();
  const take = (i: number, id: string) => {
    found.set(i, id);
    free.delete(id);
  };
  for (const [i, l] of lines.entries()) {
    for (const [id, g] of free) if (l.refs.some((r) => g.refs.includes(r)) && Math.sign(effectOn(g, account)) === Math.sign(l.paise)) {
      take(i, id);
      break;
    }
  }
  // Then the same amount, nearest day first. Banks post up to three days late.
  for (const gap of [0, 1, 2, 3]) {
    for (const [i, l] of lines.entries()) {
      if (found.has(i)) continue;
      for (const [id, g] of free) {
        const bothKnow = l.refs.length > 0 && g.refs.some((r) => /^\d{12}$/.test(r));
        if (bothKnow || effectOn(g, account) !== l.paise || Math.abs(daysBetween(g.on, l.on)) !== gap) continue;
        take(i, id);
        break;
      }
    }
  }
  return found;
}

/** "UPI-SHARMA STORE-sharma@okaxis-HDFC0001-636412345678-UPI" → "SHARMA STORE" */
export function shopIn(text: string): string {
  const parts = text.split(/[-/*|:]+/).map((p) => p.trim());
  const dull = /^(upi|imps|neft|rtgs|pos|ach|nach|ecom|p2[am]|dr|cr|db|to|from|by|transfer|tfr|trf|payment|pay|purchase|debit card|bil|onl|inb|vps|ref( no)?|[a-z]{4}0\w{6}|[x*\d\s.]+)$/i;
  const best = parts.find((p) => p.length > 2 && /[a-z]{3}/i.test(p) && !dull.test(p) && !p.includes('@'));
  return (best ?? text).slice(0, 60);
}

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const famous: [RegExp, string][] = [
  [/swiggy instamart|instamart|blinkit|zepto|bigbasket|dmart|grofers|jiomart|reliance fresh|more retail|kirana|grocer|general store|provision|supermarket|vegetable|\bmilk\b|dairy/, 'groceries'],
  [/swiggy|zomato|dominos|mcdonald|kfc|starbucks|restaurant|cafe|bakery|eatclub|biryani|dhaba|chicken|pizza|burger|\btea\b|chai|coffee|snacks|sweets|juice|lunch|dinner|breakfast|canteen|tiffin/, 'food'],
  [/uber|\bola\b|rapido|irctc|redbus|makemytrip|indigo|air india|goibibo|metro|fastag|\b(auto|cab|taxi|bus|train|parking|toll)\b/, 'travel'],
  [/petrol|hpcl|bpcl|indian ?oil|iocl|fuel|shell|filling station|service station|diesel/, 'fuel'],
  [/amazon|flipkart|myntra|ajio|meesho|nykaa|croma|decathlon/, 'shopping'],
  [/airtel|\bjio\b|vodafone|\bvi\b|bsnl|electricity|bescom|tpddl|bses|tata power|recharge|prepaid|postpaid|jiomobility|broadband|\bgas\b/, 'bills'],
  [/apollo|pharmeasy|1mg|netmeds|medplus|hospital|clinic|pharmacy|medical|medicine|chemist|diagnostic|dental/, 'health'],
  [/netflix|spotify|hotstar|youtube|google play|icloud|openai|anthropic/, 'subscriptions'],
  [/bookmyshow|pvr|inox|cinema|movie/, 'fun'],
  [/school|college|tuition|coaching|university/, 'education'],
  [/salon|parlou?r|barber|haircut/, 'personal'],
  [/\brent\b/, 'rent'],
  [/\bsalary\b|payroll/, 'salary'],
  [/interest (paid|credit|earned)|int\.? ?pd|credit interest|sb int/, 'interest-earned'],
  [/cashback/, 'cashback'],
];

/** What you last chose for this shop, then a short list of well-known ones. Null when it's a guess. `hints` is anything else known, like a note. */
export function rememberedCategory(books: Books, payee: string, kind: 'expense' | 'income', hints = ''): string | null {
  const wanted = key(payee);
  const fits = (id: string) => categoryOf(books, id)?.kind === kind && !categoryOf(books, id)!.archived;
  if (wanted) {
    let best: Group | null = null;
    let chosen: string | null = null;
    for (const g of books.groups.values()) {
      const category = g.lines.find((l) => l.category)?.category;
      if (category && fits(category) && key(g.payee) === wanted && (!best || g.on >= best.on)) [best, chosen] = [g, category];
    }
    if (chosen) return chosen;
  }
  const known = famous.find(([p]) => p.test(`${payee} ${hints}`.toLowerCase()))?.[1];
  return known && fits(known) ? known : null;
}
