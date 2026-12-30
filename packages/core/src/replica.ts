import { accountProblem, accountUsed, categoryUsed, groupProblem, type Books } from './books';
import { newId } from './ids';
import { bodies, type Account, type Bodies, type Budget, type Category, type Checkpoint, type Group, type Kind, type Repeat, type SavedCard } from './records';
import type { Op, StoredRecord, SyncReply } from './sync';

/** A change the server didn't take. It waits here until the person decides; nothing is thrown away. */
export interface Clash {
  id: string;
  kind: Kind;
  mine: Bodies[Kind] | null;
  /** What the server has. */
  theirs: Bodies[Kind] | null;
  /** Set when the server refused it. Without one, it was changed on another device first. */
  message: string | null;
}
export interface SavedState {
  epoch: string | null;
  after: number;
  outbox: Op[];
  clashes: Clash[];
}
/** Where a device keeps its copy. `save` is all or nothing. */
export interface Disk {
  load(): Promise<{ records: StoredRecord[]; state: SavedState } | null>;
  save(change: { records: StoredRecord[]; state: SavedState; replaceAll: boolean }): Promise<void>;
}
export type Send = (body: { epoch: string | null; after: number; ops: Op[] }) => Promise<SyncReply>;
export type Change = { [K in Kind]: { kind: K; id: string; body: Bodies[K] | null } }[Kind];

const BATCH = 100;
const order: Record<Kind, number> = { account: 0, category: 1, group: 2, checkpoint: 3, savedCard: 4, repeat: 5, budget: 6 };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * One device's full copy of a person's books. Every change is saved here first and shows at once;
 * `sync` sends the outbox and brings back what other devices did.
 */
export class Replica {
  /** What the server last told us. */
  private known = new Map<string, StoredRecord>();
  private state: SavedState = { epoch: null, after: 0, outbox: [], clashes: [] };
  private maps = { account: new Map<string, Account>(), category: new Map<string, Category>(), group: new Map<string, Group>(), checkpoint: new Map<string, Checkpoint>(), savedCard: new Map<string, SavedCard>(), repeat: new Map<string, Repeat>(), budget: new Map<string, Budget>() };
  private view!: Books;
  private running: Promise<void> | null = null;
  private saving: Promise<void> = Promise.resolve();
  private listeners = new Set<() => void>();

  private constructor(
    private readonly disk: Disk,
    private readonly send: Send,
  ) {
    this.refresh();
  }

  static async open(disk: Disk, send: Send): Promise<Replica> {
    const r = new Replica(disk, send);
    const saved = await disk.load();
    if (saved) {
      r.state = saved.state;
      for (const rec of saved.records) r.known.set(rec.id, rec);
      r.rebuild();
    }
    return r;
  }

  /** A new object after every change, so it can be compared. */
  get books(): Books {
    return this.view;
  }
  get unsent() {
    return this.state.outbox.length;
  }
  get clashes(): readonly Clash[] {
    return this.state.clashes;
  }
  /** False until the first full download: an empty list may not be the truth yet. */
  get ready() {
    return this.state.epoch !== null;
  }
  subscribe = (tell: () => void) => {
    this.listeners.add(tell);
    return () => void this.listeners.delete(tell);
  };

  /** Saves changes that belong together. Throws a message for the person when a rule is broken, and then saves nothing. */
  async commit(changes: Change[]): Promise<void> {
    const undo = changes.map((c) => [c, this.maps[c.kind].get(c.id)] as const);
    const ops: Op[] = [];
    try {
      for (const c of changes) {
        const body = this.checked(c);
        this.show(c.kind, c.id, body);
        ops.push({ opId: newId(), kind: c.kind, id: c.id, base: 0, body });
      }
    } catch (err) {
      for (const [c, before] of undo.reverse()) this.show(c.kind, c.id, before ?? null);
      throw err;
    }
    this.state = { ...this.state, outbox: [...this.state.outbox, ...ops] };
    this.rebase();
    this.refresh();
    await this.save([]);
  }

  /** Settles a clash with this device's version, the server's, or (for a payment) both. */
  async settle(clash: Clash, keep: 'mine' | 'theirs' | 'both') {
    if (keep !== 'theirs') {
      await this.commit([{ kind: clash.kind, id: keep === 'both' ? newId() : clash.id, body: clash.mine } as Change]);
    }
    this.state = { ...this.state, clashes: this.state.clashes.filter((c) => c !== clash) };
    this.refresh();
    await this.save([]);
  }

  /** Sends and receives until both sides agree. Calling it while it runs joins that run. */
  sync(): Promise<void> {
    this.running ??= this.run().finally(() => (this.running = null));
    return this.running;
  }

  private async run() {
    for (;;) {
      const ops = this.state.outbox.slice(0, BATCH);
      const reply = await this.send({ epoch: this.state.epoch, after: this.state.after, ops });
      if (this.state.epoch !== null && reply.epoch !== this.state.epoch) {
        await this.recover();
        continue;
      }
      const touched = this.take(ops, reply);
      this.refresh();
      await this.save(touched);
      if (!reply.more && !this.state.outbox.length) return;
    }
  }

  private take(ops: Op[], reply: SyncReply): StoredRecord[] {
    const touched = new Map<string, StoredRecord>();
    const learn = (rec: StoredRecord) => {
      if ((this.known.get(rec.id)?.version ?? 0) > rec.version) return;
      this.known.set(rec.id, rec);
      touched.set(rec.id, rec);
    };
    const finished = new Set<string>();
    const lost = new Set<string>();
    const clashes: Clash[] = [];
    reply.results.forEach((result, i) => {
      const op = ops[i]!;
      finished.add(op.opId);
      if (result.status === 'ok') return learn({ kind: op.kind, id: op.id, version: result.version, seq: 0, body: op.body } as StoredRecord);
      if (result.status === 'conflict' && result.current) learn(result.current);
      if (lost.has(op.id)) return;
      lost.add(op.id);
      const mine = this.state.outbox.findLast((o) => o.id === op.id)!.body;
      const theirs = this.known.get(op.id)?.body ?? null;
      if (!same(mine, theirs)) clashes.push({ id: op.id, kind: op.kind, mine, theirs, message: result.status === 'refused' ? result.message : null });
    });
    reply.changes.forEach(learn);
    this.state = {
      epoch: reply.epoch,
      after: reply.next,
      outbox: this.state.outbox.filter((o) => !finished.has(o.opId) && !lost.has(o.id)),
      clashes: [...this.state.clashes.filter((c) => !lost.has(c.id)), ...clashes],
    };
    this.rebase();
    for (const id of new Set([...touched.keys(), ...lost])) this.reshow(id);
    return [...touched.values()];
  }

  /** The server was restored from a backup. Learn what it has now, then give back what it lost. */
  private async recover() {
    const now = new Map<string, StoredRecord>();
    let epoch: string | null = null;
    let after = 0;
    for (let more = true; more; ) {
      const reply = await this.send({ epoch, after, ops: [] });
      if (epoch !== null && reply.epoch !== epoch) return; // restored again meanwhile: start over
      for (const rec of reply.changes) now.set(rec.id, rec);
      ({ epoch, next: after, more } = reply);
    }
    const back: Op[] = [];
    const clashes: Clash[] = [];
    for (const old of [...this.known.values()].sort((a, b) => order[a.kind] - order[b.kind] || a.seq - b.seq)) {
      const its = now.get(old.id);
      if (!its && old.body === null) continue;
      if ((its?.version ?? 0) < old.version) back.push({ opId: newId(), kind: old.kind, id: old.id, base: 0, body: old.body, version: old.version });
      else if (its!.version === old.version && !same(its!.body, old.body)) clashes.push({ id: old.id, kind: old.kind, mine: old.body, theirs: its!.body, message: null });
    }
    this.known = now;
    this.state = { epoch, after, outbox: [...back, ...this.state.outbox], clashes: [...this.state.clashes, ...clashes] };
    this.rebase();
    this.rebuild();
    await this.save([...now.values()], true);
  }

  /** Each waiting change builds on the one before it, and the first on what the server has. */
  private rebase() {
    const versions = new Map<string, number>();
    this.state.outbox = this.state.outbox.map((op) => {
      const base = versions.get(op.id) ?? this.known.get(op.id)?.version ?? 0;
      versions.set(op.id, Math.max(base + 1, op.version ?? 0));
      return op.base === base ? op : { ...op, base };
    });
  }

  private checked({ kind, id, body }: Change): Bodies[Kind] | null {
    const books = this.live();
    if (body === null) {
      if (kind === 'account' && accountUsed(id, books)) throw new Error('This account has payments. Archive it instead.');
      if (kind === 'category' && categoryUsed(id, books)) throw new Error('This category is in use. Archive it instead.');
      return null;
    }
    const parsed = bodies[kind].safeParse(body);
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Check what you entered.');
    const wrong =
      kind === 'group' ? groupProblem(parsed.data as Group, books)
      : kind === 'account' ? accountProblem(id, parsed.data as Account, books)
      : kind === 'checkpoint' && !books.accounts.has((parsed.data as Checkpoint).account) ? "That account doesn't exist any more."
      : null;
    if (wrong) throw new Error(wrong);
    return parsed.data;
  }

  private live = (): Books => ({ accounts: this.maps.account, categories: this.maps.category, groups: this.maps.group, checkpoints: this.maps.checkpoint, savedCards: this.maps.savedCard, repeats: this.maps.repeat, budgets: this.maps.budget });
  private show(kind: Kind, id: string, body: Bodies[Kind] | null) {
    const map = this.maps[kind] as Map<string, Bodies[Kind]> | undefined;
    if (!map) return; // from a newer Kosh than this one: kept, not shown
    if (body === null) map.delete(id);
    else map.set(id, body);
  }
  private reshow(id: string) {
    const waiting = this.state.outbox.findLast((o) => o.id === id);
    const rec = waiting ?? this.known.get(id);
    if (rec) this.show(rec.kind, id, rec.body);
    else for (const map of Object.values(this.maps)) map.delete(id);
  }
  private rebuild() {
    for (const map of Object.values(this.maps)) map.clear();
    for (const rec of this.known.values()) this.show(rec.kind, rec.id, rec.body);
    for (const op of this.state.outbox) this.show(op.kind, op.id, op.body);
    this.refresh();
  }
  private refresh() {
    this.view = this.live();
    this.listeners.forEach((tell) => tell());
  }
  /** One write at a time, in order. */
  private save(records: StoredRecord[], replaceAll = false): Promise<void> {
    const state = this.state;
    this.saving = this.saving.catch(() => undefined).then(() => this.disk.save({ records, state, replaceAll }));
    return this.saving;
  }
}

/** Keeps nothing after the page closes. For the website, and for tests. */
export function memoryDisk(): Disk {
  let records = new Map<string, StoredRecord>();
  let state: SavedState | null = null;
  return {
    load: () => Promise.resolve(state && structuredClone({ records: [...records.values()], state })),
    save(change) {
      if (change.replaceAll) records = new Map();
      for (const r of structuredClone(change.records)) records.set(r.id, r);
      state = structuredClone(change.state);
      return Promise.resolve();
    },
  };
}
