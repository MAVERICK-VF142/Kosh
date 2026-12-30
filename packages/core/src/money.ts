/** Money is always whole paise. ₹249.50 is 24950. */

const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** 12345678 → "₹1,23,456.78". Paise are shown only when they aren't zero. */
export function formatPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) throw new RangeError('Money must be whole paise');
  const abs = Math.abs(paise);
  const rest = abs % 100;
  const text = `₹${rupees.format((abs - rest) / 100)}${rest ? `.${String(rest).padStart(2, '0')}` : ''}`;
  return paise < 0 ? `−${text}` : text;
}

/** "1,00,000.5" → 10000050. Null when it isn't a plain rupee amount. Never goes through a decimal number. */
export function parseRupees(input: string): number | null {
  const m = /^(?:₹|rs\.?|inr)?\s*(\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.(\d{1,2}))?$/i.exec(input.trim());
  if (!m) return null;
  const paise = Number(m[1]!.replaceAll(',', '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : null;
}
