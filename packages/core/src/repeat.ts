import type { Books, Entry } from './books';
import { addDays, dayInMonth, type Day } from './dates';
import type { Group, Repeat } from './records';

/** The time after `on`. */
export function nextTime({ every, day }: Pick<Repeat, 'every' | 'day'>, on: Day): Day {
  if (every === 'week') return addDays(on, 7);
  const [y, m] = on.split('-').map(Number) as [number, number];
  return every === 'month' ? dayInMonth(y, m + 1, day) : dayInMonth(y + 1, m, day);
}

export const repeatOf = (g: Group, every: Repeat['every']): Repeat => {
  const day = Number(g.on.slice(8));
  return { every, day, nextOn: nextTime({ every, day }, g.on), payee: g.payee, note: g.note, lines: g.lines };
};

/** After this time was saved (or skipped, without a group). What was paid becomes the start for next time. */
export const moveOn = (r: Repeat, saved?: Group): Repeat => ({ ...r, ...(saved && { payee: saved.payee, note: saved.note, lines: saved.lines }), nextOn: nextTime(r, r.nextOn) });

/** The same id on every device, so two phones saving the same month's rent make one payment. */
export const timeId = (repeat: string, on: Day) => repeat.slice(0, -8) + on.replaceAll('-', '');

/** Due up to that day, soonest first. */
export const comingUp = (books: Books, until: Day): Entry<Repeat>[] =>
  [...books.repeats].filter(([, r]) => r.nextOn <= until).sort(([, a], [, b]) => (a.nextOn < b.nextOn ? -1 : a.nextOn > b.nextOn ? 1 : 0));
