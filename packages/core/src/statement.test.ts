import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { emptyBooks } from './books';
import { groupSchema, type Group } from './records';
import { newId } from './ids';
import { guessColumns, matchStatement, parseCsv, readStatement, rememberedCategory, shopIn } from './statement';

// Made-up files in the shape of common bank exports, not real ones.
const read = (csv: string, card = false) => {
  const table = parseCsv(csv);
  return readStatement(table, guessColumns(table)!, card);
};
const savings = `Test Bank,,,,,,
Account No : XXXX4821,,,,,,
Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
********,********,****,***,****,****,****
01/12/26,"UPI-SHARMA STORE-sharma@okaxis-HDFC0001-636412345678-UPI",0000636412345678,01/12/26,249.50,,"9,750.50"
02/12/26,"SALARY, DEC",N1,02/12/26,,"50,000.00","59,750.50"
02/12/26,ATM WDL,1,02/12/26,2000,,"57,750.50"
STATEMENT SUMMARY :-,,,,,,`;

describe('reading', () => {
  it('a savings statement with headings, quotes and a summary', () => {
    const s = read(savings);
    expect(s.lines.map((l) => [l.on, l.paise, l.balance])).toEqual([['2026-12-01', -24950, 975050], ['2026-12-02', 5_000_000, 5975050], ['2026-12-02', -200_000, 5775050]]);
    expect([s.adds, s.unread, s.lines[0]!.refs]).toEqual([true, [], ['636412345678']]);
  });
  it('newest first, one amount column and Dr/Cr', () => {
    const s = read('Transaction Date\tDescription\tAmount\tDr / Cr\tBalance\n30-Dec-2026\tSHOP\t100.00\tDR\t900.00\n29-Dec-2026\tAMAN\t500.00\tCR\t1,000.00');
    expect(s.lines.map((l) => l.paise)).toEqual([50000, -10000]);
    expect(s.adds).toBe(true);
  });
  it('a card: plain amounts are spending, Cr is a payment', () => {
    expect(read('Date,Transaction Details,Amount\n30/12/2026,AMAZON,"1,200.00"\n31/12/2026,PAYMENT RECEIVED,"5,000.00 Cr"', true).lines.map((l) => l.paise)).toEqual([-120000, 500000]);
  });
  it('says when balances do not add up, and which rows it could not read', () => {
    expect(read(savings.replace(',2000,', ',2001,')).adds).toBe(false);
    expect(read(savings.replace('01/12/26,"UPI', '41/12/26,"UPI')).unread).toEqual([5]);
    expect(read(savings.replace('50,000.00"', '5O,000.00"')).unread).toEqual([6]);
  });
  it('month first only when the file proves it; Excel leftovers are rounded', () => {
    const file = (d: string) => `Date,Description,Debit,Credit\n${d},X,249.10000000000002,\n01/02/2026,Y,,5`;
    expect(read(file('12/30/2026')).lines.map((l) => l.on).sort()).toEqual(['2026-01-02', '2026-12-30']);
    expect(read(file('30/12/2026')).lines.map((l) => [l.on, l.paise])).toEqual([['2026-02-01', 500], ['2026-12-30', -24910]]);
  });
  it('gives up on a file without headings', () => expect(guessColumns(parseCsv('a,b\n1,2'))).toBeNull());
  it('never loses a rupee, whatever the amounts', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -9_999_999, max: 9_999_999 }).filter((n) => n !== 0), { minLength: 1, maxLength: 40 }), (amounts) => {
        let balance = 1_000_000_00;
        const rows = amounts.map((p) => {
          balance += p;
          const text = (Math.abs(p) / 100).toFixed(2);
          return `05/12/2026,"A ""quoted"", shop",${p < 0 ? text : ''},${p > 0 ? text : ''},${(balance / 100).toFixed(2)}`;
        });
        const s = read(['Date,Particulars,Debit,Credit,Balance', ...rows].join('\r\n'));
        return s.unread.length === 0 && s.adds !== false && s.lines.map((l) => l.paise).join() === amounts.join();
      }),
    );
  });
});

describe('matching', () => {
  const bank = newId();
  const group = (on: string, paise: number, refs: string[] = [], more: Partial<Group> = {}): Group =>
    groupSchema.parse({ on, at: null, payee: '', note: '', status: 'posted', refs, refundOf: null, lines: [{ from: bank, to: null, paise, category: 'food', adjustment: false }], ...more });
  const line = (on: string, paise: number, refs: string[] = []) => ({ on, paise: -paise, refs, text: '', balance: null });
  const match = (groups: [string, Group][], lines: ReturnType<typeof line>[]) => Object.fromEntries(matchStatement({ ...emptyBooks(), groups: new Map(groups) }, bank, lines));
  it('uses the reference first, then amount and the nearest day, and each payment once', () => {
    expect(match([['a', group('2026-12-01', 100, ['636412345678'])], ['b', group('2026-12-05', 100)], ['c', group('2026-12-06', 100)]], [line('2026-12-06', 100), line('2026-12-20', 100, ['636412345678']), line('2026-12-06', 100), line('2026-12-06', 100)])).toEqual({ 0: 'c', 1: 'a', 2: 'b' });
  });
  it('two different references are two payments', () => {
    expect(match([['a', group('2026-12-01', 100, ['636412345678'])]], [line('2026-12-01', 100, ['636499999999'])])).toEqual({});
  });
});

it('finds the shop and remembers its category', () => {
  expect([shopIn('UPI-SHARMA STORE-sharma@okaxis-HDFC0001-636412345678-UPI'), shopIn('UPI/DR/636412345678/Aman V/SBIN/aman@ok'), shopIn('POS 512345XXXXXX1234 AMAZON')]).toEqual(['SHARMA STORE', 'Aman V', 'POS 512345XXXXXX1234 AMAZON']);
  const g = groupSchema.parse({ on: '2026-12-01', at: null, payee: 'Swiggy', note: '', status: 'posted', refs: [], refundOf: null, lines: [{ from: newId(), to: null, paise: 1, category: 'family', adjustment: false }] });
  const books = { ...emptyBooks(), groups: new Map([['g', g]]) };
  expect([rememberedCategory(books, 'SWIGGY', 'expense'), rememberedCategory(emptyBooks(), 'Swiggy Ltd', 'expense'), rememberedCategory(books, 'Unknown', 'expense'), rememberedCategory(books, 'Swiggy', 'income')]).toEqual(['family', 'food', null, null]);
});
