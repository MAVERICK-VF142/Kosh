import { guessColumns, type Table } from './statement';

/** A piece of text on a page. `y` grows downwards. */
export interface Word {
  text: string;
  x: number;
  right: number;
  y: number;
  height: number;
}
type Line = Word[];

const MONEY = /^[(+−-]?\s*(?:₹|rs\.?|inr)?\s*[+−-]?\d[\d,]*\.\d{2}\s*\)?\s*(?:\(?(?:dr|cr)\.?\)?)?$/i;
const DATE = /^\d{1,2}[\s/.-]*(?:\d{1,2}|[a-z]{3,9})[\s/.,-]*(?:\d{4}|\d{2})\b/i;

/** Words on one level, left to right, joined when only a space apart. */
function linesOf(page: Word[]): Line[] {
  const lines: Line[] = [];
  for (const w of page.filter((p) => p.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.at(-1);
    if (line && Math.abs(line[0]!.y - w.y) < Math.min(line[0]!.height, w.height) * 0.5) line.push(w);
    else lines.push([w]);
  }
  return lines.map((line) => {
    const out: Line = [];
    for (const w of line.sort((a, b) => a.x - b.x)) {
      const last = out.at(-1);
      const gap = last ? w.x - last.right : Infinity;
      if (last && gap < w.height * 0.45) out[out.length - 1] = { ...last, text: `${last.text}${gap > w.height * 0.12 ? ' ' : ''}${w.text}`, right: Math.max(last.right, w.right) };
      else out.push({ ...w, text: w.text.trim() });
    }
    return out;
  });
}

/** A heading may take two or three lines: "Withdrawal" over "Amt.". */
function stack(lines: Line[]): Line {
  const cells: Line = [];
  for (const w of lines.flat()) {
    const over = cells.find((c) => c.x < w.right && w.x < c.right);
    if (over) Object.assign(over, { text: `${over.text} ${w.text}`, x: Math.min(over.x, w.x), right: Math.max(over.right, w.right) });
    else cells.push({ ...w });
  }
  return cells.sort((a, b) => a.x - b.x);
}
const near = (w: Word, c: Word) => Math.min(Math.abs(w.x - c.x), Math.abs(w.right - c.right), Math.abs(w.x + w.right - c.x - c.right) / 2);

/**
 * A PDF has no table, only words at places. This finds the headings, then puts every amount and date
 * under the closest one. It can be wrong, so what it makes goes through the same checks as a file
 * from the bank: rows that can't be read are named, and balances must follow from the amounts.
 */
export function tableFromPdf(pages: Word[][]): Table | null {
  let table: Table | null = null;
  let heads: Line = [];
  let title = '';
  let kinds: { date: number; text: number; money: number[] } | null = null;

  for (const page of pages) {
    const lines = linesOf(page);
    let open = false; // a row that further lines may belong to
    let lastY = 0;
    for (let i = 0; i < lines.length; i++) {
      const found = [1, 2, 3].map((n) => ({ n, cells: stack(lines.slice(i, i + n)) })).find(({ n, cells }) => i + n <= lines.length && !cells.some((c) => MONEY.test(c.text)) && guessColumns([cells.map((c) => c.text)]));
      if (found) {
        // The rest of a tall heading, as long as it isn't a payment yet.
        let { n } = found;
        while (n < 3 && lines[i + n] && !lines[i + n]!.some((w) => DATE.test(w.text) || MONEY.test(w.text)) && lines[i + n]![0]!.y - lines[i + n - 1]![0]!.y < lines[i]![0]!.height * 1.6) n++;
        const cells = stack(lines.slice(i, i + n));
        const c = guessColumns([cells.map((w) => w.text)]);
        if (c) {
          const now = cells.map((w) => w.text).join('|');
          if (!table) {
            table = [cells.map((w) => w.text)];
            title = now;
            kinds = { date: c.date, text: c.text, money: [c.out, c.in, c.amount, c.balance].filter((k) => k !== null) };
          }
          // The same headings on the next page may sit elsewhere. Others start another table: not this one.
          if (now === title) heads = cells;
          i += n - 1;
          open = false;
          continue;
        }
      }
      if (!table || !kinds) continue;
      const { date, text, money } = kinds;
      const line = lines[i]!;
      const first = line[0]!;
      const day = DATE.exec(first.text);
      const starts = day && near(first, heads[date]!) < Math.max(40, heads[date]!.right - heads[date]!.x);
      if (!starts && (!open || first.y - lastY > first.height * 2.2)) {
        open = false;
        continue;
      }
      if (starts) {
        table.push(heads.map(() => ''));
        open = true;
      }
      lastY = first.y;
      const row = table.at(-1)!;
      const add = (k: number, s: string) => void (row[k] = row[k] ? `${row[k]} ${s}` : s);
      line.forEach((w, at) => {
        if (at === 0 && starts) {
          add(date, day[0]);
          const rest = w.text.slice(day[0].length).trim();
          if (rest) add(text, rest);
        } else if (MONEY.test(w.text)) {
          add(money.reduce((best, k) => (near(w, heads[k]!) < near(w, heads[best]!) ? k : best)), w.text);
        } else {
          const k = heads.reduce((best, h, j) => (near(w, h) < near(w, heads[best]!) ? j : best), 0);
          // Long descriptions run past their heading; only a short thing right under another one is that one's.
          add(!money.includes(k) && k !== date && near(w, heads[k]!) < w.height * 1.5 ? k : /^(dr|cr)\.?$/i.test(w.text) && !money.includes(k) ? k : text, w.text);
        }
      });
    }
  }
  return table && table.length > 1 ? table : null;
}
