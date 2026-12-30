import type { CardNetwork } from './records';

/** The digits of a card number, or null when one was mistyped: the last digit checks the others. */
export function readCardNumber(typed: string): string | null {
  const digits = typed.replace(/[\s-]/g, '');
  if (!/^\d{12,19}$/.test(digits)) return null;
  const sum = [...digits].reverse().reduce((total, d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  return sum % 10 === 0 ? digits : null;
}

/** "9/27", "09/27" or "092027" as "09/27", or null. */
export function readExpiry(typed: string): string | null {
  const m = /^(0?[1-9]|1[0-2])\s*[/-]?\s*(?:20)?(\d{2})$/.exec(typed.trim());
  return m && `${m[1]!.padStart(2, '0')}/${m[2]}`;
}

/** A guess from the first digits. RuPay shares some of its ranges with others; in India it's the likely one. */
export function networkOf(digits: string): CardNetwork {
  const four = Number(digits.slice(0, 4));
  if (digits.startsWith('4')) return 'visa';
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^(60|65|81|82|508|353|356)/.test(digits)) return 'rupay';
  if (/^(36|38|30[0-5])/.test(digits)) return 'diners';
  if (/^5[1-5]/.test(digits) || (four >= 2221 && four <= 2720)) return 'mastercard';
  return 'other';
}

/** As printed on the card. */
export const spaced = (digits: string) => (digits.length === 15 ? digits.replace(/(.{4})(.{6})(.{5})/, '$1 $2 $3') : digits.replace(/(.{4})(?=.)/g, '$1 '));
