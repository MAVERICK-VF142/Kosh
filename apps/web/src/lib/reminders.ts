import { addDays, cardBill, comingUp, type Books, type Day } from '@kosh/core';

export interface Reminder {
  title: string;
  body: string;
  on: Day;
  /** The page it opens. */
  page: { to: '/repeats/$id' | '/accounts/$id'; id: string; family?: boolean };
}

const AHEAD = 45;
/** Android keeps only so many alarms for one app. */
const MOST = 50;
/** What to say and when. No amounts: anyone can read a locked phone's notifications. */
export function reminders(books: Books, today: Day): Reminder[] {
  const until = addDays(today, AHEAD);
  const repeats = comingUp(books, until)
    .filter(([, r]) => r.nextOn >= today)
    .map(([id, r]): Reminder => ({ title: `${r.payee || 'A repeating payment'} is due today`, body: 'Open Kosh to check and save it.', on: r.nextOn, page: { to: '/repeats/$id', id } }));
  const bills = [...books.accounts].flatMap(([id, a]): Reminder[] => {
    const bill = a.archived ? null : cardBill(books, id, today);
    if (!bill?.dueOn || !bill.duePaise || bill.dueOn > until) return [];
    // Two days early: a card payment can take a day to arrive.
    return [{ title: `${a.name} bill is due soon`, body: 'The due date is in 2 days.', on: addDays(bill.dueOn, -2), page: { to: '/accounts/$id', id } }];
  });
  return [...repeats, ...bills].filter((r) => r.on >= today).sort((a, b) => (a.on < b.on ? -1 : 1)).slice(0, MOST);
}

/** From both books, soonest first. Each one from the family's says so. */
export function allReminders(mine: Books, family: { name: string; books: Books } | null, today: Day): Reminder[] {
  const shared = family ? reminders(family.books, today).map((r): Reminder => ({ ...r, body: `In ${family.name}. ${r.body}`, page: { ...r.page, family: true } })) : [];
  return [...reminders(mine, today), ...shared].sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0)).slice(0, MOST);
}
