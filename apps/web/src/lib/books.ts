import { emptyBooks, memoryDisk, Replica, type Books, type Change, type Clash, type SyncReply } from '@kosh/core';
import { api, ApiFailure, isApp } from './api';
import { hideCard } from './cards';
import { emptyInbox } from './inbox';
import { stopReminders } from './remind';
import { signedOut } from './session';
import { store } from './store';

interface Open {
  books: Books;
  /** False until the first download, so "no accounts" is never shown by mistake. */
  ready: boolean;
  unsent: number;
  clashes: readonly Clash[];
  problem: string | null;
  /** The phone's own copy can't be read. */
  stuck: boolean;
}
const nothing: Open = { books: emptyBooks(), ready: false, unsent: 0, clashes: [], problem: null, stuck: false };
const view = store<Open>(nothing);
export const useOpen = view.use;
export const useBooks = () => view.use().books;

let replica: Replica | null = null;
let owner = '';
let wait = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

const show = (problem = view.get().problem) => {
  if (replica) view.set({ books: replica.books, ready: replica.ready, unsent: replica.unsent, clashes: replica.clashes, problem, stuck: false });
};

export async function syncNow() {
  const mine = replica;
  if (!mine) return;
  clearTimeout(timer);
  try {
    await mine.sync();
    if (mine !== replica) return;
    wait = 0;
    show(null);
    timer = setTimeout(() => void syncNow(), 60_000);
  } catch (err) {
    if (mine !== replica) return;
    if (err instanceof ApiFailure && err.status === 401) return void signedOut();
    show(err instanceof Error ? err.message : 'Something went wrong.');
    // 2 s, 4 s, 8 s … 5 min, each a little random so phones don't all come back at once.
    wait = Math.min(wait ? wait * 2 : 2000, 300_000);
    timer = setTimeout(() => void syncNow(), wait * (0.75 + Math.random() / 2));
  }
}

/** Opens the signed-in person's books, and gives back a way to close them. */
export function openBooks(userId: string): () => void {
  let closed = false;
  owner = userId;
  // Shared payments wait for the person who shared them, not for whoever signs in next.
  const before = localStorage.getItem('inboxOf');
  if (before && before !== userId) void emptyInbox();
  localStorage.setItem('inboxOf', userId);
  let leave = () => {};
  // A browser may be a shared computer, so nothing stays behind there.
  const disk = isApp ? import('./phone').then((p) => p.openDisk(userId)) : Promise.resolve(memoryDisk());
  const send = (body: object) => api<SyncReply>('POST', '/sync', body);
  void disk.then((d) => Replica.open(d, send)).then((r) => {
    if (closed) return;
    replica = r;
    leave = r.subscribe(() => show());
    show(null);
    void syncNow();
  }, () => closed || view.set({ ...nothing, stuck: true }));
  const soon = () => document.visibilityState === 'visible' && void syncNow();
  const hold = (e: BeforeUnloadEvent) => replica && replica.unsent + replica.clashes.length > 0 && e.preventDefault();
  addEventListener('online', soon);
  document.addEventListener('visibilitychange', soon);
  addEventListener('beforeunload', hold);
  return () => {
    closed = true;
    hideCard();
    clearTimeout(timer);
    leave();
    replica = null;
    view.set(nothing);
    removeEventListener('online', soon);
    document.removeEventListener('visibilitychange', soon);
    removeEventListener('beforeunload', hold);
  };
}

const open = () => {
  if (!replica) throw new Error('Kosh is still opening. Try again in a moment.');
  return replica;
};
export async function commit(...changes: Change[]) {
  await open().commit(changes);
  void syncNow();
}
export async function settle(clash: Clash, keep: 'mine' | 'theirs' | 'both') {
  await open().settle(clash, keep);
  void syncNow();
}

/** Changes only this device has, after one more try to send them. */
export async function unsaved(): Promise<number> {
  await replica?.sync().catch(() => undefined);
  return replica ? replica.unsent + replica.clashes.length : 0;
}
const wipe = async () => {
  if (isApp && owner) await (await import('./phone')).wipeDisk(owner);
};
/** Signing out on purpose: this device keeps nothing. */
export async function closeForGood() {
  replica = null;
  await wipe();
  await emptyInbox();
  await stopReminders();
  await signedOut();
}
/** Only when the phone's copy can't be read: removes it, so it can be downloaded again. */
export async function startAgain() {
  await wipe();
  location.reload();
}
