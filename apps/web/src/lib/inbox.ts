import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isApp } from './api';
import { takeText, type Capture } from './capture';
import { store } from './store';
import { toast } from './ui-state';

interface Shared {
  addListener(event: 'shared', tell: (data: { text: string }) => void): Promise<PluginListenerHandle>;
}

/** Payments shared with Kosh and not yet checked. Only on this device, sealed like the sign-in key. */
export const inbox = store<readonly Capture[]>([]);
/** Opened as soon as the books are ready. */
export const arrived = store<string | null>(null);

function set(next: readonly Capture[]) {
  inbox.set(next);
  if (isApp) void SecureStorage.setItem('inbox', JSON.stringify(next)).catch(() => undefined);
}
export const done = (id: string) => set(inbox.get().filter((c) => c.id !== id));
export async function emptyInbox() {
  inbox.set([]);
  if (isApp) await SecureStorage.removeItem('inbox').catch(() => undefined);
}

export function take(text: string): string | null {
  const taken = takeText(text);
  if ('say' in taken) return taken.say;
  set([...inbox.get(), taken.capture]);
  arrived.set(taken.capture.id);
  return null;
}

export async function listen() {
  if (!isApp) return;
  try {
    const saved = await SecureStorage.getItem('inbox');
    if (saved) inbox.set(JSON.parse(saved) as Capture[]);
  } catch {
    await emptyInbox();
  }
  await registerPlugin<Shared>('Shared').addListener('shared', ({ text }) => {
    const say = take(text);
    if (say) toast.set({ text: say });
  });
}
