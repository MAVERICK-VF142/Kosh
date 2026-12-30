import type { Books, Day } from '@kosh/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { isApp } from './api';
import { reminders, type Reminder } from './reminders';
import { store } from './store';

export const remindOn = store(isApp && localStorage.getItem('remind') === '1');
/** The page of a reminder that was tapped. */
export const tapped = store<Reminder['page'] | null>(null);

async function clear() {
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
}

let last = '';
let running: Promise<void> = Promise.resolve();
/** Makes the phone's alarms agree with the books. Cheap when nothing changed. */
export function remind(books: Books, today: Day): Promise<void> {
  if (!remindOn.get()) return running;
  const list = reminders(books, today);
  const key = JSON.stringify([today, list]);
  if (key === last) return running;
  last = key;
  return (running = running
    .then(async () => {
      await clear();
      const now = Date.now();
      const notifications = list
        // Not exact: Kosh has no permission for that, and asking opens a settings page instead of setting the alarm.
        .map(({ title, body, on, page }, i) => ({ id: i + 1, title, body, isExactNotification: false, schedule: { at: new Date(`${on}T09:00:00`), allowWhileIdle: true }, extra: page }))
        .filter((n) => n.schedule.at.getTime() > now);
      if (notifications.length) await LocalNotifications.schedule({ notifications });
    })
    .catch(() => void (last = '')));
}

export async function setRemind(next: boolean) {
  if (next && (await LocalNotifications.requestPermissions()).display !== 'granted') throw new Error("Allow notifications for Kosh in this phone's settings first.");
  localStorage.setItem('remind', next ? '1' : '0');
  last = '';
  remindOn.set(next);
  if (!next) await clear();
}

/** Signing out: nothing of this person may show up later. */
export async function stopReminders() {
  if (!isApp) return;
  last = '';
  await running;
  await clear().catch(() => undefined);
}

if (isApp) void LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => tapped.set(notification.extra as Reminder['page']));
