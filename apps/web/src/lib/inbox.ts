import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isApp } from './api';
import { takeText, type Capture } from './capture';
import { store } from './store';
import { toast } from './ui-state';

interface Shared {
  pick(): Promise<void>;
  addListener(event: 'shared', tell: (data: { text: string; about: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'reading', tell: () => void): Promise<PluginListenerHandle>;
}

const shared = registerPlugin<Shared>('Shared');
/** Opens the phone's own picker. What's chosen arrives like anything shared. */
export const pickPicture = () => shared.pick();

/** Payments shared with Kosh and not yet checked. Only on this device, sealed like the sign-in key. */
export const inbox = store<readonly Capture[]>([]);
/** Opened as soon as the books are ready. */
export const arrived = store<string | null>(null);
/** One that needs an account first: there's nowhere to put it yet. */
export const homeless = store<string | null>(null);
/** The last share that wasn't a payment, so the person hears why. `text` is what was read; never kept. */
export const unread = store<{ say: string; text: string; about: string } | null>(null);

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
  keepIt(taken.capture);
  return null;
}
function keepIt(capture: Capture) {
  unread.set(null);
  set([...inbox.get(), capture]);
  arrived.set(capture.id);
}

export async function listen() {
  if (!isApp) return;
  try {
    const saved = await SecureStorage.getItem('inbox');
    if (saved) inbox.set(JSON.parse(saved) as Capture[]);
  } catch {
    await emptyInbox();
  }
  await shared.addListener('reading', () => toast.set({ text: 'Reading your picture' }));
  await shared.addListener('shared', ({ text, about }) => {
    toast.set(null);
    const taken = takeText(text);
    if ('say' in taken) unread.set({ say: taken.say, text: taken.secret ? '' : text.trim(), about });
    else keepIt(taken.capture);
  });
}
