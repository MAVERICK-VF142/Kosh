import { addDays, dayOf, isDay, type Day } from './dates';
import { parseRupees } from './money';

/**
 * Turns the text of a payment (shared, pasted, or read from a picture) into fields. It runs on the
 * device and only ever fills in a form: the person always sees it before anything is saved.
 *
 * The layouts are from memory of common apps and bank messages, not from a collection of real ones.
 * Every real one that is misread should become a test here.
 */
export type Reading =
  | { kind: 'payment'; payment: ReadPayment }
  /** Nothing to save: a code, a request for money, a failed payment, or no payment at all. */
  | { kind: 'otp' | 'request' | 'nothing' }
  | { kind: 'failed'; payment: ReadPayment };

export interface ReadPayment {
  direction: 'out' | 'in';
  paise: number;
  /** False when a ₹ may have been read as a digit, or several amounts are possible. */
  amountSure: boolean;
  /** What it is if the first digit was really a ₹. Seen on a phone: "₹24.50" read as "724.50". */
  amountOr: number | null;
  payee: string;
  upiId: string | null;
  /** What was written with the payment, unless it's only the app's own words. */
  note: string;
  /** Null when the text has no date. */
  on: Day | null;
  at: number | null;
  refs: string[];
  /** Last digits of your account or card. */
  digits: string | null;
  /** Your bank, when the receipt names it. */
  bank: string | null;
  /** Last digits of your other account, when you moved money to yourself. */
  toDigits: string | null;
  pending: boolean;
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const two = (n: number) => String(n).padStart(2, '0');

/** Day first, as written in India. A year may have two digits. */
export function readDay(text: string, today: Day): Day | null {
  const build = (y: string | undefined, m: number, d: number): Day | null => {
    const year = !y ? today.slice(0, 4) : y.length === 2 ? `20${y}` : y;
    const day = `${year}-${two(m)}-${two(d)}`;
    if (!isDay(day)) return null;
    if (y || day <= today) return day;
    const before = `${Number(year) - 1}${day.slice(4)}`; // "30 Dec" seen in January
    return isDay(before) ? before : null;
  };
  const found = (m: RegExpExecArray | null, order: (m: RegExpExecArray) => Day | null) => {
    const day = m && order(m);
    return day && day <= addDays(today, 1) ? day : null;
  };
  const name = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
  const at = (s: string) => months.indexOf(s.toLowerCase().slice(0, 3)) + 1;
  return (
    found(/\b(20\d\d)-(\d\d)-(\d\d)(?!\d)/.exec(text), (m) => build(m[1], Number(m[2]), Number(m[3]))) ??
    found(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/.exec(text), (m) => build(m[3], Number(m[2]), Number(m[1]))) ??
    found(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s,/-]*${name}[\\s,.'/-]*(20\\d\\d|\\d\\d(?!\\d|:))?`, 'i').exec(text), (m) => build(m[3], at(m[2]!), Number(m[1]))) ??
    found(new RegExp(`\\b${name}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?(?!\\d)`, 'i').exec(text), (m) => build(m[3], at(m[1]!), Number(m[2])))
  );
}

/** A screenshot starts with the phone's own clock and battery. They aren't the payment's time or amount. */
function withoutStatusBar(text: string): string {
  const lines = text.split('\n');
  const clock = lines.slice(0, 3).findIndex((l) => /^\s*\d{1,2}:\d{2}(?!.*\b([ap]\.?m|20\d\d)\b).{0,12}$/i.test(l));
  if (clock < 0 || lines.length < 5) return text;
  let end = clock + 1;
  while (end < lines.length && /^[^\p{L}₹\d]*\d{0,3}[^\p{L}₹\d]*$/u.test(lines[end]!)) end++;
  return [...lines.slice(0, clock), ...lines.slice(end)].join('\n');
}

function readTime(text: string): string | null {
  const m = /\b(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap])\.?m\b/i.exec(text) ?? /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/.exec(text);
  if (!m) return null;
  let hour = Number(m[1]);
  if (hour > 23 || Number(m[2]) > 59) return null;
  if (m[3]) hour = (hour % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return `${two(hour)}:${m[2]}`;
}

const units = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const scales: Record<string, number> = { thousand: 1e3, lakh: 1e5, lac: 1e5, lakhs: 1e5, crore: 1e7, crores: 1e7 };
/** "Two Hundred Forty Nine and Fifty Paise" → 24950 */
export function rupeesInWords(text: string): number | null {
  const count = (part: string) => {
    let total = 0;
    let run = 0;
    let seen = false;
    for (const word of part.toLowerCase().split(/[^a-z]+/)) {
      const u = units.indexOf(word);
      const t = word ? tens.indexOf(word) : -1;
      if (u >= 0) run += u;
      else if (t >= 2) run += t * 10;
      else if (word === 'hundred') run *= 100;
      else if (Object.hasOwn(scales, word)) {
        total += run * scales[word]!;
        run = 0;
      } else if (['', 'and', 'rupees', 'rupee', 'only', 'paise', 'paisa'].includes(word)) continue;
      else return null;
      seen = true;
    }
    return seen ? total + run : null;
  };
  const m = /rupees?\s+([a-z\s-]+?)(?:\s+and\s+([a-z\s-]+?)\s+pais[ae])?\s+only\b/i.exec(text);
  const rupees = m && count(m[1]!);
  if (!m || rupees === null) return null;
  const paise = m[2] ? count(m[2]) : 0;
  return paise === null ? null : rupees * 100 + paise;
}

const NUMBER = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`;
/** An amount after these words isn't what was paid. */
const ASIDE = /(bal(ance)?|limit|lmt|cashback|reward|won|win|earn(ed)?|save[d]?|off|upto|up to|outstanding|due|charges?|fee)\W*(is|of|rs|inr|:)?\W*$/i;

function readAmount(input: string): { paise: number; sure: boolean; or?: number | null } | null {
  const pick = (pattern: RegExp) =>
    [...text.matchAll(pattern)].flatMap((m) => {
      const paise = parseRupees(m[1]!.replace(/,$/, ''));
      return paise && !ASIDE.test(text.slice(Math.max(0, m.index - 30), m.index)) ? [paise] : [];
    });
  // "₹1,000.00" is sometimes read as "₹1.000.00", which must not become ₹1.
  const text = input.replace(/(\d)\.(\d{3}\.\d{2})(?!\d)/g, '$1,$2');
  const marked = pick(new RegExp(String.raw`(?:₹|\brs\.?|\binr\.?)\s*${NUMBER}`, 'gi'));
  const words = rupeesInWords(text);
  if (words) return { paise: words, sure: marked.length === 0 || marked.includes(words) };
  if (marked.length) {
    // "Sent Rs.500" and the like say which one is the payment; otherwise they must agree.
    const verb = new RegExp(String.raw`^\W*(sent|paid|received|debited|credited|spent)?\W*(?:₹|rs\.?|inr)`, 'i').test(text);
    return { paise: marked[0]!, sure: verb || marked.every((p) => p === marked[0]) };
  }
  const after = pick(new RegExp(String.raw`(?:debited|credited|paid|sent|spent|received)\s+(?:by|for|with|of)?\s*${NUMBER}(?=\s|$)`, 'gi'));
  if (after.length) return { paise: after[0]!, sure: true };
  // A number alone on a line: the big amount, whose ₹ may have been read as another character.
  const alone = pick(/^[^\d\n]{0,2}(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d{1,7}(?:\.\d{1,2})?)$/gm);
  if (!alone.length) alone.push(...pick(/(?<![\d.,:/-])(\d[\d,]*\.\d{2})(?![\d.:/-])/g).slice(0, 1)); // beside other words
  if (!alone.length) return null;
  const [paise] = [...pick(/^[^\d\n]{0,2}(\d[\d,]*\.\d{2})$/gm), ...alone] as [number]; // the big amount often has paise
  const rest = String(paise).slice(1); // in paise, so what's left is still in paise
  return { paise, sure: false, or: rest.startsWith('0') || rest.length < 3 ? null : Number(rest) };
}

const OUT = /\b(paid|sent|debited|spent|withdrawn|purchase|transferred to|money sent|trf to)\b|^\s*to\b/im;
const IN = /\b(received|credited|deposited|refund(ed)?|money received|reversed)\b|^\s*from\b/im;

const UPI_ID = /(?<![\w.-])([\w.-]{2,60}@[a-z][a-z0-9]{1,20})(?![\w.-]*\.[a-z])/i;

function readDirection(text: string): 'out' | 'in' | null {
  const [out, into] = [text.search(OUT), text.search(IN)];
  if (out < 0 && into < 0) {
    // Some receipts never say "paid". The person still checks it before it's saved.
    const receipt = /\b(success(ful(ly)?)?|completed|receipt|transaction|upi)\b/i.test(text) && (UPI_ID.test(text) || readRefs(text).length > 0);
    return receipt ? 'out' : null;
  }
  if (out < 0 || into < 0) return out < 0 ? 'in' : 'out';
  // "From: you, To: shop" below the amount lists both sides. "From Aman" at the very top is money received.
  const listed = /^\s*from\b/i.test(text.slice(into)) && text.slice(0, into).trim() !== '';
  return out <= into || listed ? 'out' : 'in';
}

const NOT_A_NAME = /^(a\/?c|acct|account|your|you|bank|upi|vpa|card|rs\b|inr|₹|\d+$|x{2,}|\*)|\b(bank a\/?c|a\/c no)\b/i;
const tidy = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/^(vpa|mr|mrs|ms|m\/s)\.?\s+/i, '')
    .replace(/^[\s:.,;*-]+|[\s:.,;*(-]+$/g, '')
    .slice(0, 80);
const isName = (s: string) => s.length > 1 && /\p{L}/u.test(s) && !NOT_A_NAME.test(s);

function readPayee(text: string, direction: 'out' | 'in'): string {
  const heads = direction === 'out' ? 'paid to|sent to|transferred to|paying|to|banking name' : 'received from|banking name|from|sent by';
  const lines = text.split('\n').map((l) => l.trim());
  // Pictures: a heading, with the name beside or below it.
  if (lines.length > 3) {
    for (const [i, line] of lines.entries()) {
      const m = new RegExp(`^(?:${heads})\\b\\s*:?\\s*(.*)$`, 'i').exec(line);
      if (!m) continue;
      for (const option of [m[1]!, lines[i + 1] ?? '']) if (isName(tidy(option)) && !option.includes('@')) return tidy(option);
    }
  }
  // Messages: "… to NAME on …", "… at NAME.", "…; NAME credited".
  const stop = String.raw`(?=\s+(?:on|ref|refno|upi|via|using|thru|through|avl|not|if|for|dated?|info|is|has)\b|\s*[;,(\n]|\.(?:\s|$)|\s*$|\s+-)`;
  const starts = direction === 'out' ? ['trf to', 'paid to', 'sent to', 'to', 'at'] : ['received from', 'from', 'by'];
  for (const start of starts) {
    for (const m of text.matchAll(new RegExp(String.raw`\b${start}\s+(.{2,60}?)${stop}`, 'gi'))) if (isName(tidy(m[1]!))) return tidy(m[1]!);
  }
  // No heading at all: the name is right above its UPI ID.
  const id = lines.findIndex((l) => UPI_ID.test(l));
  const above = tidy(lines[id - 1] ?? '');
  if (id > 0 && isName(above) && !/\b(upi|id|success\w*|completed|payment|transaction|from|to)\b/i.test(above)) return above;
  const credited = direction === 'out' && /;\s*(.{2,60}?)\s+credited\b/i.exec(text);
  return credited && isName(tidy(credited[1]!)) ? tidy(credited[1]!) : '';
}

function readNote(text: string): string {
  const lines = text.split('\n').map((l) => l.trim());
  const at = lines.findIndex((l) => /^(remarks?|notes?|message)\s*:?$/i.test(l));
  // BHIM has two columns: "From UPI ID" beside "Remarks", and under them the ID beside the remark.
  const found = at >= 0 ? lines[at + (/upi id$/i.test(lines[at - 1] ?? '') ? 2 : 1)] : /^(?:remarks?|notes?|message)\s*:\s*(.+)$/im.exec(text)?.[1]?.trim();
  return found && !/\bupi\b|paid super fast|view history|share receipt|credited account|@|^\W*$|^(na|nil|none|payment)$/i.test(found) ? found.slice(0, 100) : '';
}

function readRefs(text: string): string[] {
  const refs = new Set<string>();
  const labelled = /(?:utr|rrn|ref(?:erence)?(?:\s*(?:no|number|id))?|upi|transaction id)\b[^\d\n]{0,30}\n?[^\d\n]{0,20}(\d{12})(?!\d)/gi;
  for (const m of text.matchAll(labelled)) refs.add(m[1]!);
  if (!refs.size) {
    const loose = [...text.matchAll(/(?<![\d+])(\d{12})(?!\d)/g)].map((m) => m[1]!).filter((n) => !n.startsWith('91'));
    if (new Set(loose).size === 1) refs.add(loose[0]!);
  }
  const own = /\b(T\d{18,26})\b/.exec(text); // PhonePe's own number
  if (own) refs.add(own[1]!);
  return [...refs].slice(0, 6);
}

export function readPayment(input: string, now: number): Reading {
  const text = withoutStatusBar(input.normalize('NFKC').replace(/\r/g, '').replace(/[\u200b-\u200f\u2060]/g, '').slice(0, 5000));
  if (/\b\d{4,8}\b\s+is\s+(your|the|an?)?\s*[\w\s]{0,30}(otp|one[- ]time|code|password)|\b(otp|one[- ]time password|verification code)\b(?:[^.\n]|\.\d){0,80}?(is|:)\s*\d{4,8}\b/i.test(text)) return { kind: 'otp' };
  if (/\b(has requested|requested (money|rs|₹|inr)|payment request|collect request|is requesting|requests? (rs|₹|inr))/i.test(text)) return { kind: 'request' };

  const amount = readAmount(text);
  const direction = readDirection(text);
  if (!amount || !direction) return { kind: 'nothing' };

  const today = dayOf(now);
  const on = readDay(text, today);
  const time = on && readTime(text);
  // Not the start of "******1234@okaxis": that's someone's UPI ID.
  const digits = /(?:[x*•]{2,}|\bx|\*|\ba\/?c(?:\s*no\.?)?|\bacct|\baccount|\bcard|\bbank|\bending(?:\s+(?:with|in))?)[\s:.*x•-]*(\d{3,4})(?![\d,@]|\.\d)/i.exec(text)?.[1] ?? null;
  const toSelf = /\bself[- ]?transfer\b/i.test(text);
  const fine = /\b(success(ful(ly)?)?|completed)\b/i.test(text);
  const payment: ReadPayment = {
    direction,
    paise: amount.paise,
    amountSure: amount.sure,
    amountOr: amount.or ?? null,
    payee: readPayee(text, direction),
    upiId: UPI_ID.exec(text)?.[1]?.toLowerCase() ?? null,
    note: readNote(text),
    on,
    at: on && time ? Date.parse(`${on}T${time}:00+05:30`) : null,
    refs: readRefs(text),
    digits: toSelf ? null : digits,
    bank: /^\s*(?:sent from|paid from|debited from|credited (?:account|to)|received in)\s*:?\s*(.*\bbank\b.*)$/im.exec(text)?.[1]?.trim().slice(0, 60) ?? null,
    toDigits: toSelf ? digits : null,
    pending: !fine && /\b(pending|processing|in progress)\b/i.test(text),
  };
  if (!fine && /\b(failed|declined|unsuccessful|not debited|cancelled)\b/i.test(text)) return { kind: 'failed', payment };
  return { kind: 'payment', payment };
}
