import { expect, it } from 'vitest';
import { tableFromPdf, type Word } from './pdf-table';
import { guessColumns, readStatement } from './statement';

/** Letters 5 wide and 10 high. A place like "r300" is where the text ends. */
const page = (...rows: [number, ...(readonly [number | string, string])[]][]): Word[] =>
  rows.flatMap(([y, ...cells]) =>
    cells.map(([at, text]) => {
      const wide = text.length * 5;
      const x = typeof at === 'string' ? Number(at.slice(1)) - wide : at;
      return { text, x, right: x + wide, y, height: 10 };
    }),
  );
const read = (...pages: Word[][]) => {
  const t = tableFromPdf(pages)!;
  return readStatement(t, guessColumns(t)!, false);
};
const heading = (y: number) => [y, [20, 'Date'], [90, 'Narration'], [300, 'Withdrawal'], [380, 'Deposit'], [460, 'Balance']] as const;

it('puts each amount under its heading, and long descriptions together', () => {
  const s = read(
    page(
      [20, [20, 'Test Bank'], [300, 'Statement of account']],
      [40, [20, 'Period 01/12/2026 to 31/12/2026']],
      [60, ...(heading(60).slice(1) as [])],
      [80, [20, '28/12/26'], [90, 'UPI-SWIGGY-HDFC0001-636400000001'], ['r350', '300.00'], ['r500', '9,700.00']],
      [92, [90, 'UPI']],
      [110, [20, '29/12/26'], [90, 'SALARY DEC'], ['r415', '50,000.00'], ['r500', '59,700.00']],
      [300, [20, 'This is a computer generated statement']],
    ),
  );
  expect(s.lines.map((l) => [l.on, l.paise, l.balance])).toEqual([['2026-12-28', -30000, 970000], ['2026-12-29', 5000000, 5970000]]);
  expect(s.lines[0]!.text).toContain('636400000001');
  expect(s.lines[0]!.text).toContain('UPI');
  expect(s.lines[1]!.text).toBe('SALARY DEC');
  expect(s.adds).toBe(true);
});

it('goes on over pages, with the headings again or without them', () => {
  const row = (y: number, day: string, out: string, balance: string) => [y, [20, day], [90, 'SHOP'], ['r350', out], ['r500', balance]] as [number, ...(readonly [number | string, string])[]];
  const s = read(
    page([10, ...(heading(10).slice(1) as [])], row(30, '01/12/2026', '10.00', '90.00'), [700, [250, 'Page 1 of 3']]),
    page([10, ...(heading(10).slice(1) as [])], row(30, '02/12/2026', '20.00', '70.00')),
    page(row(30, '03/12/2026', '30.00', '40.00')),
  );
  expect(s.lines.map((l) => l.paise)).toEqual([-1000, -2000, -3000]);
  expect(s.lines.map((l) => l.text)).toEqual(['SHOP', 'SHOP', 'SHOP']);
  expect(s.adds).toBe(true);
});

it('reads headings on two lines, and one amount column with Dr or Cr', () => {
  const s = read(page([10, [20, 'Txn'], [90, 'Description'], [300, 'Amount'], [360, 'Dr/Cr'], [460, 'Balance']], [21, [20, 'Date'], [300, '(INR)']], [40, [20, '5 Dec 2026'], [90, 'ATM'], ['r330', '500.00'], [360, 'DR'], ['r500', '500.00']], [60, [20, '6 Dec 2026'], [90, 'REFUND'], ['r330', '100.00'], [360, 'CR'], ['r500', '600.00']]));
  expect(s.lines.map((l) => [l.on, l.paise])).toEqual([['2026-12-05', -50000], ['2026-12-06', 10000]]);
  expect(s.adds).toBe(true);
});

it('gives up when there is no table', () => {
  expect(tableFromPdf([page([10, [20, 'Dear customer'], [90, 'thank you']])])).toBeNull();
  expect(tableFromPdf([])).toBeNull();
});
