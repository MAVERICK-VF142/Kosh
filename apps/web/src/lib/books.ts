import { emptyBooks, memoryDisk, Replica, type Books, type Change, type Clash, type SyncReply } from '@kosh/core';
import { api, ApiFailure } from './api';
import { signedOut } from './session';
import { store } from './store';

interface Open {
  books: Books;
  /** False until the first download, so "no accounts" is never shown by mistake. */
  ready: boolean;
  unsent: number;
  clashes: readonly Clash[];
  problem: string | null;
}
const nothing: Open = { books: emptyBooks(), ready: false, unsent: 0, clashes: [], problem: null };
const view = store<Open>(nothing);
export const useOpen = view.use;
export const useBooks = () => view.use().books;

let replica: Replica | null = null;
let wait = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

const show = (problem = view.get().problem) => {
  if (replica) view.set({ books: replica.books, ready: replica.ready, unsent: replica.unsent, clashes: replica.clashes, problem });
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
export function openBooks(): () => void {
  let closed = false;
  let leave = () => {};
  void Replica.open(memoryDisk(), (body) => api<SyncReply>('POST', '/sync', body)).then((r) => {
    if (closed) return;
    replica = r;
    leave = r.subscribe(() => show());
    show(null);
    void syncNow();
  });
  const soon = () => document.visibilityState === 'visible' && void syncNow();
  const hold = (e: BeforeUnloadEvent) => replica?.unsent && e.preventDefault();
  addEventListener('online', soon);
  document.addEventListener('visibilitychange', soon);
  addEventListener('beforeunload', hold);
  return () => {
    closed = true;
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
