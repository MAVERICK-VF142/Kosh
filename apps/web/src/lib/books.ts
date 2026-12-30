import { emptyBooks, memoryDisk, Replica, type Books, type Change, type Clash, type SyncReply } from '@kosh/core';
import { api, ApiFailure, isApp } from './api';
import { hideCard } from './cards';
import { emptyInbox } from './inbox';
import { stopReminders } from './remind';
import { queries, signedOut } from './session';
import { store } from './store';
import { toast } from './ui-state';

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

/** A person's own book, and the one they share with their family. Both stay open and keep saving, whichever is on screen. */
export type Which = 'mine' | 'family';
interface Shelf {
  view: ReturnType<typeof store<Open>>;
  replica: Replica | null;
  /** Where the server keeps it. */
  path: string;
  /** What this phone's copy is called. */
  copy: string;
  wait: number;
  timer: ReturnType<typeof setTimeout> | undefined;
}
const shelf = (): Shelf => ({ view: store<Open>(nothing), replica: null, path: '', copy: '', wait: 0, timer: undefined });
const shelves: Record<Which, Shelf> = { mine: shelf(), family: shelf() };
const all = Object.values(shelves);

export const which = store<Which>(localStorage.getItem('book') === 'family' ? 'family' : 'mine');
export function lookAt(next: Which) {
  if (next === which.get()) return;
  localStorage.setItem('book', next);
  toast.set(null); // its Undo belongs to the other book
  hideCard();
  which.set(next);
}
const current = () => shelves[which.get()];

/** The book on screen. */
export function useOpen(): Open {
  const mine = shelves.mine.view.use();
  const family = shelves.family.view.use();
  return which.use() === 'mine' ? mine : family;
}
export const useMine = shelves.mine.view.use;
export const useFamilyBook = shelves.family.view.use;
export const useBooks = () => useOpen().books;
/** Where the server keeps the book on screen. */
export const bookPath = () => current().path;

const show = (s: Shelf, problem = s.view.get().problem) => {
  const r = s.replica;
  if (r) s.view.set({ books: r.books, ready: r.ready, unsent: r.unsent, clashes: r.clashes, problem, stuck: false });
};

async function syncOne(s: Shelf) {
  const mine = s.replica;
  if (!mine) return;
  clearTimeout(s.timer);
  try {
    await mine.sync();
    if (mine !== s.replica) return;
    s.wait = 0;
    show(s, null);
    s.timer = setTimeout(() => void syncOne(s), 60_000);
  } catch (err) {
    if (mine !== s.replica) return;
    if (err instanceof ApiFailure && err.status === 401) return void signedOut();
    if (err instanceof ApiFailure && err.code === 'no_family') return void putAwayFamily();
    show(s, err instanceof Error ? err.message : 'Something went wrong.');
    // 2 s, 4 s, 8 s … 5 min, each a little random so phones don't all come back at once.
    s.wait = Math.min(s.wait ? s.wait * 2 : 2000, 300_000);
    s.timer = setTimeout(() => void syncOne(s), s.wait * (0.75 + Math.random() / 2));
  }
}
export const syncNow = () => Promise.all(all.map(syncOne));

/** Puts a book on its shelf, and gives back a way to take it off. */
function place(s: Shelf, copy: string, path: string): () => void {
  let closed = false;
  Object.assign(s, { copy, path, wait: 0 });
  let leave = () => {};
  // A browser may be a shared computer, so nothing stays behind there.
  const disk = isApp ? import('./phone').then((p) => p.openDisk(copy)) : Promise.resolve(memoryDisk());
  const send = (body: object) => api<SyncReply>('POST', `${path}/sync`, body);
  void disk.then((d) => Replica.open(d, send)).then((r) => {
    if (closed) return;
    s.replica = r;
    leave = r.subscribe(() => show(s));
    show(s, null);
    void syncOne(s);
  }, () => closed || s.view.set({ ...nothing, stuck: true }));
  return () => {
    closed = true;
    clearTimeout(s.timer);
    leave();
    s.replica = null;
    s.view.set(nothing);
  };
}

/** Opens the signed-in person's books, and gives back a way to close them. */
export function openBooks(userId: string): () => void {
  // Shared payments wait for the person who shared them, not for whoever signs in next.
  const before = localStorage.getItem('inboxOf');
  if (before && before !== userId) void emptyInbox();
  localStorage.setItem('inboxOf', userId);
  const close = place(shelves.mine, userId, '');
  const soon = () => document.visibilityState === 'visible' && void syncNow();
  const hold = (e: BeforeUnloadEvent) => waiting() > 0 && e.preventDefault();
  addEventListener('online', soon);
  document.addEventListener('visibilitychange', soon);
  addEventListener('beforeunload', hold);
  return () => {
    hideCard();
    close();
    removeEventListener('online', soon);
    document.removeEventListener('visibilitychange', soon);
    removeEventListener('beforeunload', hold);
  };
}

/** Opens the family's book, or clears away the copy of one this person has left. */
export function openFamily(userId: string, familyId: string | null): (() => void) | undefined {
  // Named after the person too: what someone hadn't sent must never go out in another's name.
  const copy = familyId && `${userId}-${familyId}`;
  const old = localStorage.getItem('familyCopy');
  if (old && old !== copy && old.startsWith(userId)) void wipe(old);
  if (!copy) {
    if (old?.startsWith(userId)) localStorage.removeItem('familyCopy');
    lookAt('mine');
    return;
  }
  localStorage.setItem('familyCopy', copy);
  return place(shelves.family, copy, `/families/${familyId}`);
}

const open = () => {
  const { replica } = current();
  if (!replica) throw new Error('Kosh is still opening. Try again in a moment.');
  return replica;
};
export async function commit(...changes: Change[]) {
  const s = current();
  if (s === shelves.family && changes.some((c) => c.kind === 'savedCard')) throw new Error('Saved cards are private. Choose your own book on Home first.');
  await open().commit(changes);
  void syncOne(s);
}
/** One payment in both books. Both or neither. */
export async function commitBoth(own: Change[], shared: Change[]) {
  const { mine, family } = shelves;
  if (!mine.replica || (shared.length && !family.replica)) throw new Error('Kosh is still opening. Try again in a moment.');
  const back = undoing('mine', own);
  await mine.replica.commit(own);
  try {
    if (shared.length) await family.replica!.commit(shared);
  } catch (err) {
    await mine.replica.commit(back);
    throw err;
  }
  void syncNow();
}
/** The changes that put things back as they are now. */
export function undoing(book: Which, changes: Change[]): Change[] {
  const b = shelves[book].view.get().books;
  const maps = { account: b.accounts, category: b.categories, group: b.groups, checkpoint: b.checkpoints, savedCard: b.savedCards, repeat: b.repeats, budget: b.budgets };
  return changes.map(({ kind, id }) => ({ kind, id, body: maps[kind].get(id) ?? null }) as Change).reverse();
}
export async function settle(clash: Clash, keep: 'mine' | 'theirs' | 'both') {
  const s = current();
  await open().settle(clash, keep);
  void syncOne(s);
}

const waiting = (from = all) => from.reduce((n, { replica: r }) => n + (r ? r.unsent + r.clashes.length : 0), 0);
/** Changes only this device has, after one more try to send them. */
export async function unsaved(only?: Which): Promise<number> {
  const from = only ? [shelves[only]] : all;
  await Promise.all(from.map((s) => s.replica?.sync().catch(() => undefined)));
  return waiting(from);
}
const wipe = async (copy: string) => {
  if (isApp && copy) await (await import('./phone')).wipeDisk(copy);
};
/** After leaving a family, or being removed from it: this device keeps nothing of it. */
export async function putAwayFamily() {
  const s = shelves.family;
  clearTimeout(s.timer);
  s.replica = null;
  s.view.set(nothing);
  lookAt('mine');
  await wipe(s.copy);
  localStorage.removeItem('familyCopy');
  await queries.invalidateQueries({ queryKey: ['me'] });
  queries.removeQueries({ queryKey: ['family'] });
}
/** Signing out on purpose: this device keeps nothing. */
export async function closeForGood() {
  for (const s of all) s.replica = null;
  for (const s of all) await wipe(s.copy);
  shelves.family.copy = '';
  for (const key of ['familyCopy', 'book']) localStorage.removeItem(key);
  which.set('mine');
  await emptyInbox();
  await stopReminders();
  await signedOut();
}
/** Only when the phone's copy can't be read: removes it, so it can be downloaded again. */
export async function startAgain() {
  await wipe(current().copy);
  location.reload();
}
