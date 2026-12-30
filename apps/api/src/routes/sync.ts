import {
  accountProblem,
  accountUsed,
  bodies,
  categoryUsed,
  groupProblem,
  syncBody,
  type Account,
  type Books,
  type Budget,
  type Category,
  type Checkpoint,
  type Group,
  type Op,
  type OpResult,
  type Repeat,
  type Revision,
  type SavedCard,
  type StoredRecord,
  type SyncReply,
} from '@kosh/core';
import { and, asc, eq, gt, max } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Context } from '../app';
import type { Db } from '../db';
import { familyMembers, familyOps, familyRecords, familyRevisions, meta, ops, records, revisions, type BookTables } from '../db/schema';
import { AppError, notFound } from '../errors';

const PAGE = 500;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Row = typeof records.$inferSelect;
const stored = ({ kind, id, version, seq, body }: Row) => ({ kind, id, version, seq, body }) as StoredRecord;

/** Whose book a request is about, and how its changes are signed. */
interface Book {
  id: string;
  by: string;
}
export function syncRoutes(app: FastifyInstance, ctx: Context) {
  const { db, session } = ctx;
  bookRoutes(app, ctx, '', { records, revisions, ops }, true, (req) => {
    const { user, device } = session(req);
    return { id: user.id, by: device.name };
  });
  // The address names the family, so a phone that missed a change of family can't write into the wrong one.
  bookRoutes(app, ctx, '/families/:family', { records: familyRecords, revisions: familyRevisions, ops: familyOps }, false, (req) => {
    const { user } = session(req);
    const { family } = req.params as { family: string };
    const member = db.select().from(familyMembers).where(and(eq(familyMembers.userId, user.id), eq(familyMembers.familyId, family))).get();
    if (!member) throw new AppError(403, 'no_family', "You're not in this family any more.");
    return { id: family, by: user.name };
  });
}

function bookRoutes(app: FastifyInstance, { db, now }: Context, prefix: string, { records, revisions, ops }: BookTables, own: boolean, bookOf: (req: FastifyRequest) => Book) {
  /** One book's records. Every lookup goes through here, so an id from another book finds nothing. */
  const mine = (tx: Tx, bookId: string) => {
    const row = (id: string) => tx.select().from(records).where(and(eq(records.bookId, bookId), eq(records.id, id))).get();
    const live = <T>(kind: Row['kind'], id: string) => {
      const r = row(id);
      return r?.kind === kind && r.body !== null ? (r.body as T) : undefined;
    };
    /** Only for rare changes that need to look at everything. */
    const all = (): Books => {
      const rows = tx.select().from(records).where(eq(records.bookId, bookId)).all().filter((r) => r.body !== null);
      const of = <T>(kind: Row['kind']) => new Map(rows.filter((r) => r.kind === kind).map((r) => [r.id, r.body as T]));
      return { accounts: of<Account>('account'), categories: of<Category>('category'), groups: of<Group>('group'), checkpoints: of<Checkpoint>('checkpoint'), savedCards: of<SavedCard>('savedCard'), repeats: of<Repeat>('repeat'), budgets: of<Budget>('budget') };
    };
    return { row, live, all };
  };

  /** Why this change breaks the books, or null. The same rules run on the phone first. */
  function problem(tx: Tx, bookId: string, op: Op, before: Row | undefined): string | null {
    const my = mine(tx, bookId);
    if (op.body === null) {
      if (op.kind === 'account' && accountUsed(op.id, my.all())) return 'This account has payments. Archive it instead.';
      if (op.kind === 'category' && categoryUsed(op.id, my.all())) return 'This category is in use. Archive it instead.';
      return null;
    }
    if (op.kind === 'group') {
      const get = <T>(kind: Row['kind']) => ({ get: (id: string) => my.live<T>(kind, id), has: (id: string) => my.live(kind, id) !== undefined });
      return groupProblem(op.body as Group, {
        accounts: get<Account>('account') as Books['accounts'],
        categories: get<Category>('category') as Books['categories'],
        groups: get<Group>('group'),
      });
    }
    if (op.kind === 'account') {
      const next = op.body as Account;
      const later = before?.body && next.openingOn > (before.body as Account).openingOn;
      return later ? accountProblem(op.id, next, my.all()) : null;
    }
    if (op.kind === 'checkpoint') return my.live('account', (op.body as Checkpoint).account) ? null : "That account doesn't exist any more.";
    return null;
  }

  function apply({ id: bookId, by }: Book, op: Op): OpResult {
    return db.transaction((tx): OpResult => {
      const { opId, id, kind } = op;
      const done = tx.select().from(ops).where(and(eq(ops.bookId, bookId), eq(ops.opId, opId))).get();
      if (done) return { opId, status: 'ok', version: done.version };

      const before = mine(tx, bookId).row(id);
      if ((before?.version ?? 0) !== op.base) return { opId, status: 'conflict', current: before ? stored(before) : null };
      const refuse = (message: string): OpResult => ({ opId, status: 'refused', message });
      if (kind === 'savedCard' && !own) return refuse("Saved cards are only for your own book.");
      if (before && before.kind !== kind) return refuse('That id is already used for something else.');
      if (!before && op.body === null) return refuse("That doesn't exist.");
      if (op.body !== null) {
        const parsed = bodies[kind].safeParse(op.body);
        if (!parsed.success) return refuse(parsed.error.issues[0]?.message ?? 'Check what you entered.');
        op = { ...op, body: parsed.data };
      }
      const wrong = problem(tx, bookId, op, before);
      if (wrong) return refuse(wrong);

      const version = Math.max(op.base + 1, op.version ?? 0);
      const last = tx.select({ seq: max(records.seq) }).from(records).where(eq(records.bookId, bookId)).get();
      const change = { version, seq: (last?.seq ?? 0) + 1, body: op.body };
      tx.insert(records)
        .values({ bookId, id, kind, ...change })
        .onConflictDoUpdate({ target: [records.bookId, records.id], set: change })
        .run();
      // A deleted card, or one locked with an old password, mustn't stay behind.
      if (kind === 'savedCard') tx.delete(revisions).where(and(eq(revisions.bookId, bookId), eq(revisions.recordId, id))).run();
      tx.insert(revisions).values({ bookId, recordId: id, version, at: now(), device: by, body: op.body }).run();
      tx.insert(ops).values({ bookId, opId, version }).run();
      return { opId, status: 'ok', version };
    }, { behavior: 'immediate' });
  }

  /** Takes a device's changes, oldest first, and answers with everything it hasn't seen. */
  app.post(`${prefix}/sync`, { bodyLimit: 2 * 1024 * 1024 }, (req): SyncReply => {
    const book = bookOf(req);
    const body = syncBody.parse(req.body);
    const epoch = db.select().from(meta).where(eq(meta.key, 'epoch')).get()!.value;
    if (body.epoch !== null && body.epoch !== epoch) return { epoch, results: [], changes: [], next: 0, more: false };
    const results = (body.ops as Op[]).map((op) => apply(book, op));
    const rows = db
      .select()
      .from(records)
      .where(and(eq(records.bookId, book.id), gt(records.seq, body.after)))
      .orderBy(asc(records.seq))
      .limit(PAGE + 1)
      .all();
    const page = rows.slice(0, PAGE);
    return {
      epoch,
      results,
      changes: page.map(stored),
      next: page.at(-1)?.seq ?? body.after,
      more: rows.length > PAGE,
    };
  });

  app.get<{ Params: { id: string } }>(`${prefix}/records/:id/history`, (req): Revision[] => {
    const book = bookOf(req);
    const list = db
      .select({ version: revisions.version, at: revisions.at, device: revisions.device, body: revisions.body })
      .from(revisions)
      .where(and(eq(revisions.bookId, book.id), eq(revisions.recordId, req.params.id)))
      .orderBy(asc(revisions.version))
      .all();
    if (!list.length) throw notFound();
    return list;
  });
}
