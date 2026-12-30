import { describe, expect, it } from 'vitest';
import { readDay, readPayment, rupeesInWords, type ReadPayment } from './read-payment';

// Made-up people and numbers, in the shape of common apps and messages. Not real receipts.
const now = Date.parse('2026-12-30T20:00:00+05:30');
const read = (text: string) => readPayment(text, now);
const payment = (text: string) => {
  const r = read(text);
  if (r.kind !== 'payment') throw new Error(`read as ${r.kind}`);
  return r.payment;
};
const at = Date.parse('2026-12-30T18:42:00+05:30');

describe('payments', () => {
  it.each<[string, string, Partial<ReadPayment>]>([
    [
      'Google Pay picture',
      'To Sharma General Store\n₹249.50\nPay again\nCompleted\n30 Dec 2026, 6:42 pm\nHDFC Bank 4821\nUPI transaction ID\n636412345678\nTo: SHARMA GENERAL STORE\nsharma.store@okaxis\nFrom: TEST PERSON (HDFC Bank)\ntest@okhdfcbank',
      { direction: 'out', paise: 24950, amountSure: true, payee: 'Sharma General Store', upiId: 'sharma.store@okaxis', on: '2026-12-30', at, refs: ['636412345678'], digits: '4821', pending: false },
    ],
    [
      'PhonePe picture',
      'Transaction Successful\n06:42 pm on 30 Dec 2026\nPaid to\nSharma General Store\n₹1,00,249\nsharma@ybl\nTransfer Details\nTransaction ID\nT2612301842001234567890\nDebited from\nXXXXXX4821\n₹1,00,249\nUTR: 636412345678',
      { direction: 'out', paise: 10024900, amountSure: true, payee: 'Sharma General Store', at, refs: ['636412345678', 'T2612301842001234567890'], digits: '4821' },
    ],
    [
      'Paytm picture whose ₹ became a 7: the words win',
      'Paid Successfully\n7249\nRupees Two Hundred Forty Nine Only\nTo: Sharma General Store\nUPI ID: sharma@paytm\nFrom: Test Person\nHDFC Bank - 4821\nUPI Ref No: 636412345678\n06:42 PM, 30 Dec 2026',
      { direction: 'out', paise: 24900, amountSure: true, payee: 'Sharma General Store', digits: '4821', at },
    ],
    ['a picture with no ₹ at all', 'Paid to\nTea Stall\n2500\nCompleted\n30 Dec 2026', { paise: 250000, amountSure: false, payee: 'Tea Stall' }],
    ['money received', 'From Aman Verma\n₹400\nCompleted\n30 Dec, 6:42 pm\nTo: TEST PERSON\nHDFC Bank 4821', { direction: 'in', paise: 40000, payee: 'Aman Verma', on: '2026-12-30' }],
    ['HDFC message', 'Sent Rs.249.50\nFrom HDFC Bank A/C *4821\nTo SHARMA STORE\nOn 30/12/26\nRef 636412345678\nNot You?\nCall 18000000000/SMS BLOCK UPI', { direction: 'out', paise: 24950, amountSure: true, payee: 'SHARMA STORE', on: '2026-12-30', refs: ['636412345678'], digits: '4821' }],
    ['SBI message', 'Dear UPI user A/C X4821 debited by 249.5 on date 30Dec26 trf to SHARMA STORE Refno 636412345678. If not u? call 1800000000. -SBI', { direction: 'out', paise: 24950, amountSure: true, payee: 'SHARMA STORE', on: '2026-12-30', refs: ['636412345678'], digits: '4821' }],
    ['ICICI message', 'ICICI Bank Acct XX821 debited for Rs 249.50 on 30-Dec-26; SHARMA STORE credited. UPI:636412345678. Call 18000000 for dispute.', { direction: 'out', paise: 24950, payee: 'SHARMA STORE', on: '2026-12-30', refs: ['636412345678'], digits: '821' }],
    ['card message, not its limit', 'INR 1,200.00 spent on ICICI Bank Card XX9012 on 30-Dec-26 at AMAZON. Avl Lmt: INR 88,000.00. Not you? Call 18000000', { direction: 'out', paise: 120000, amountSure: true, payee: 'AMAZON', digits: '9012' }],
    ['credit message', 'Rs.500.00 credited to HDFC Bank A/c XX4821 on 30-12-26 from VPA aman@okaxis (UPI 636412345678)', { direction: 'in', paise: 50000, payee: 'aman@okaxis', upiId: 'aman@okaxis', digits: '4821', refs: ['636412345678'] }],
    // In the shape of real screenshots, with made-up people and numbers.
    ['Samsung Wallet, to a shop', '21:01\n6\n47\nReceipt\nSHARMA STORE\n******1234@okaxis\nHDFC BANK\n30 DEC 2026, 18:42:20\n₹160.00\nSent\nSent from:\nState Bank of India\nTransaction ID:\n715210000001\nNotes:\nUPI\nView history\nShare receipt\nRepeat\nPowered by\nAXIS BANK\nUPI', { direction: 'out', paise: 16000, amountSure: true, payee: 'SHARMA STORE', on: '2026-12-30', at, refs: ['715210000001'], digits: null, bank: 'State Bank of India', toDigits: null }],
    ['Samsung Wallet whose ₹ became a 7', '21:01\n6\n47\nReceipt\nMeena\nmeena.das@pingpay\nUCO BANK\n30 DEC 2026, 18:42:20\n71,000.00\nSent\nSent from:\nUCO Bank\nTransaction ID:\n715210000001\nNotes:\nUPI\nView history\nShare receipt\nRepeat\nPowered by\nAXIS BANK\nUPI', { paise: 7100000, amountSure: false, amountOr: 100000, payee: 'Meena', at, digits: null, bank: 'UCO Bank' }],
    ['Samsung Wallet, to your own account', '21:01\n6\n47\nReceipt\nSelf-transfer\n******XXXXXXX4821 | SBIN0000001\n30 DEC 2026, 18:42:20\n₹275.00\nSent\nSent from:\nUCO Bank\nTransaction ID:\n715210000001\nNotes:\nUPI\nView history\nShare receipt\nRepeat\nPowered by\nAXIS BANK\nUPI', { direction: 'out', paise: 27500, payee: '', digits: null, toDigits: '4821', bank: 'UCO Bank', refs: ['715210000001'] }],
    ['BHIM, received', '21:02\n47\nReceived\n₹275.00\nBanking Name\nMEENA  DAS\nTransaction ID\nDate & Time\n091500000001\n30th Dec 26,\n06:42 pm\nFrom UPI ID\nRemarks\nmeenadas@ok\nPaid super fast\nsbi\nCredited account\nState Bank Of India\nXXXX4821\nProcess details\nPayment initiated by MEENA\nDAS\nPayment transferred from MEENA\nDAS’s account\nPayment received by TEST  PERSON\nHome', { direction: 'in', paise: 27500, amountSure: true, payee: 'MEENA DAS', on: '2026-12-30', at, refs: ['091500000001'], digits: '4821', bank: 'State Bank Of India', note: '', pending: false }],
    ['a remark beside a UPI ID', 'Received\n₹160.00\nBanking Name\nMEENA DAS\nFrom UPI ID\nRemarks\nmeenadas@ok\nmango juice\nsbi\nCredited account\nState Bank Of India', { direction: 'in', note: 'mango juice', payee: 'MEENA DAS' }],
    ['BHIM, paid', '21:02\n47\nPaid\n₹275.00\nBanking Name\nMEENA  DAS\nTransaction ID\nDate & Time\n091500000001\n30th Dec 26,\n06:42 pm\nTo UPI ID\nRemarks\n******5678@okaxis\nUPI CIRCLE\nOn Behalf\nBhimuser\nProcess details\nPayment initiated by MEENA\nDAS\nPayment transferred from MEENA\nDAS’s account\nPayment received by TEST  PERSON\nHome', { direction: 'out', paise: 27500, payee: 'MEENA DAS', on: '2026-12-30', at, refs: ['091500000001'], digits: null, bank: null }],
    ['a comma read as a dot, and words beside the amount', 'Receipt\nMeena\nmeena.das@pingpay\n30 DEC 2026, 18:42:20\n₹1.000.00 Sent\nTransaction ID: 715210000001', { direction: 'out', paise: 100000, payee: 'Meena', refs: ['715210000001'] }],
    ['no ₹ and no "sent"', 'Receipt\nMeena\nmeena.das@pingpay\n30 DEC 2026, 18:42:20\nAmount 250.00\nTransaction ID: 715210000001', { direction: 'out', paise: 25000, amountSure: false, payee: 'Meena' }],
    // Guesses at other apps.
    ['both sides listed, yours first', 'Transaction Successful\n₹250\nFrom\nTEST PERSON\ntest@upi\nTo\nSHARMA STORE\nsharma@okaxis\nRRN 636412345678\n30 Dec 2026', { direction: 'out', paise: 25000, payee: 'SHARMA STORE', refs: ['636412345678'] }],
    ['only says it worked', 'Payment successful\n₹250.00\nSHARMA STORE\nsharma@okaxis\n30 Dec 2026 6:42 pm\nUPI transaction ID\n636412345678\nHDFC Bank ••4821', { direction: 'out', paise: 25000, payee: 'SHARMA STORE', refs: ['636412345678'], digits: '4821', at }],
    ['money received, saying so before both sides', 'Received\n₹400\nFrom\nAman Verma\nTo\nTEST PERSON\n30 Dec 2026', { direction: 'in', paise: 40000, payee: 'Aman Verma' }],
    ['still pending', 'Payment pending\n₹500\nPaid to\nAman\n30 Dec 2026', { pending: true }],
    ['cashback beside it', 'Paid to\nShop\n₹500\nCompleted\nYou won ₹21 cashback of ₹21', { paise: 50000 }],
  ])('%s', (_, text, want) => expect(payment(text)).toMatchObject(want));

  it('a ₹ read as a digit: offers what it may really be', () => {
    const picture = (amount: string) => payment(`To Tea Stall\n${amount}\nCompleted\n30 Dec 2026, 6:42 pm\nHDFC Bank 4821`);
    expect(picture('724.50')).toMatchObject({ paise: 72450, amountSure: false, amountOr: 2450 });
    expect(picture('71,249')).toMatchObject({ paise: 7124900, amountOr: 124900 });
    expect(picture('500')).toMatchObject({ paise: 50000, amountSure: false, amountOr: null }); // "₹00" is nothing
    expect(picture('5')).toMatchObject({ amountOr: null });
    expect(picture('₹24.50')).toMatchObject({ paise: 2450, amountSure: true, amountOr: null });
  });

  it('two different amounts, and nothing to say which: not sure', () => {
    expect(payment('Shop bill\nPaid to\nShop\n₹500\n₹520\n30 Dec 2026').amountSure).toBe(false);
  });
});

describe('what must never become a payment', () => {
  it.each([
    ['otp', '482913 is your OTP for a payment of Rs 5,000 to SHOP. Do not share it.'],
    ['otp', 'OTP for txn of INR 500.00 at SHOP on card XX9012 is 482913. Never share.'],
    ['request', 'Aman has requested ₹500 from you on Google Pay'],
    ['failed', 'Payment failed\n₹500\nPaid to\nAman\n30 Dec 2026'],
    ['nothing', 'Happy new year! See you at 6:42 pm'],
    ['nothing', 'Get a loan up to Rs 5,00,000 today'],
    ['nothing', ''],
  ])('%s: %s', (kind, text) => expect(read(text).kind).toBe(kind));
  it('but a footer about codes or failures changes nothing', () => {
    expect(read('Sent Rs.10 To SHOP On 30/12/26. Never share your OTP or PIN.').kind).toBe('payment');
    expect(read('Paid Successfully\n₹10\nTo: Shop\nIf it failed, money returns in 3 days').kind).toBe('payment');
  });
});

it('reads Indian dates, and last year in January', () => {
  const day = (s: string) => readDay(s, '2027-01-02');
  expect(['30 Dec, 6:42 pm', '01/02/2026', '30-12-26', 'Dec 30, 2026', '2026-12-30', '31/02/2026', '30 Dec 2027'].map(day)).toEqual(['2026-12-30', '2026-02-01', '2026-12-30', '2026-12-30', '2026-12-30', null, null]);
});
it('reads amounts in words', () => {
  expect(rupeesInWords('Rupees One Lakh Two Thousand Five Hundred and Fifty Paise Only')).toBe(10250050);
  expect(rupeesInWords('Rupees Twenty Only')).toBe(2000);
  expect(rupeesInWords('Rupees are fun only')).toBeNull();
});
