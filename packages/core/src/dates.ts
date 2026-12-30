/** Days are "2026-12-31" everywhere: they compare as text and have no time zone to get wrong. */
export type Day = string;

const india = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
/** The day it is in India at that moment. */
export const dayOf = (ms: number): Day => india.format(ms);

const utc = (day: Day) => Date.parse(`${day}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const isDay = (text: string) => /^(19|20)\d\d-\d\d-\d\d$/.test(text) && !Number.isNaN(utc(text)) && iso(utc(text)) === text;
export const addDays = (day: Day, n: number): Day => iso(utc(day) + n * 86_400_000);
export const daysBetween = (from: Day, to: Day) => Math.round((utc(to) - utc(from)) / 86_400_000);

/** The 31st of a 30-day month is its last day. `month` may run past 1–12. */
export function dayInMonth(year: number, month: number, day: number): Day {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return iso(Date.UTC(year, month - 1, Math.min(day, last)));
}
export const monthOf = (day: Day) => day.slice(0, 7);
export const monthRange = (month: string): { from: Day; to: Day } => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return { from: `${month}-01`, to: dayInMonth(y, m, 31) };
};
export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return monthOf(dayInMonth(y, m + by, 1));
};
