import { randomUUID } from 'node:crypto';
import { familyBody, joinFamilyBody, type CodeLink, type Family } from '@kosh/core';
import { and, asc, eq, gt, lte } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Context } from '../app';
import { hashRecoveryCode, newRecoveryCode } from '../auth/sessions';
import type { Db } from '../db';
import { families, familyInvites, familyMembers, users } from '../db/schema';
import { AppError, notFound } from '../errors';

const INVITE_LIFE = 7 * 86_400_000;
type Tx = Pick<Db, 'select' | 'insert' | 'update' | 'delete'>;

const memberOf = (db: Tx, userId: string) => db.select().from(familyMembers).where(eq(familyMembers.userId, userId)).get();
export const familyOf = (db: Tx, userId: string) =>
  db.select({ id: families.id, name: families.name }).from(familyMembers).innerJoin(families, eq(families.id, familyMembers.familyId)).where(eq(familyMembers.userId, userId)).get() ?? null;

/** The last one out takes the book with them. Otherwise whoever joined first becomes the owner. */
export function leaveFamily(tx: Tx, userId: string) {
  const me = memberOf(tx, userId);
  if (!me) return;
  tx.delete(familyMembers).where(eq(familyMembers.userId, userId)).run();
  const next = tx.select().from(familyMembers).where(eq(familyMembers.familyId, me.familyId)).orderBy(asc(familyMembers.joinedAt)).get();
  if (!next) tx.delete(families).where(eq(families.id, me.familyId)).run();
  else if (me.owner) tx.update(familyMembers).set({ owner: true }).where(eq(familyMembers.userId, next.userId)).run();
}

export function familyRoutes(app: FastifyInstance, { db, now, session, throttle }: Context) {
  const strict = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };
  const already = () => new AppError(409, 'in_family', "You're already in a family. Leave it first.");
  const mine = (req: FastifyRequest) => {
    const { user } = session(req);
    const member = memberOf(db, user.id);
    if (!member) throw notFound();
    return member;
  };
  const owned = (req: FastifyRequest) => {
    const member = mine(req);
    if (!member.owner) throw new AppError(403, 'not_owner', 'Only the person who runs this family can do that.');
    return member;
  };

  app.get('/family', (req): Family => {
    const me = mine(req);
    const { id, name } = familyOf(db, me.userId)!;
    const members = db
      .select({ id: users.id, name: users.name, owner: familyMembers.owner, joinedAt: familyMembers.joinedAt })
      .from(familyMembers)
      .innerJoin(users, eq(users.id, familyMembers.userId))
      .where(eq(familyMembers.familyId, id))
      .orderBy(asc(familyMembers.joinedAt))
      .all();
    return { id, name, members };
  });

  app.post('/family', (req, reply) => {
    const { user } = session(req);
    const { name } = familyBody.parse(req.body);
    db.transaction((tx) => {
      if (memberOf(tx, user.id)) throw already();
      const id = randomUUID();
      tx.insert(families).values({ id, name, createdAt: now() }).run();
      tx.insert(familyMembers).values({ userId: user.id, familyId: id, owner: true, joinedAt: now() }).run();
    }, { behavior: 'immediate' });
    return reply.code(204).send();
  });

  app.post('/family/invite', (req, reply): CodeLink => {
    const { familyId } = owned(req);
    const code = newRecoveryCode();
    const expiresAt = now() + INVITE_LIFE;
    db.delete(familyInvites).where(lte(familyInvites.expiresAt, now())).run();
    db.insert(familyInvites).values({ codeHash: hashRecoveryCode(code), familyId, expiresAt }).run();
    reply.code(201);
    return { code, expiresAt };
  });

  app.post('/family/join', strict, (req, reply) => {
    const { user } = session(req);
    const codeHash = hashRecoveryCode(joinFamilyBody.parse(req.body).code);
    throttle.attempt(req.ip, `family ${user.id}`);
    db.transaction((tx) => {
      if (memberOf(tx, user.id)) throw already();
      const used = tx.delete(familyInvites).where(and(eq(familyInvites.codeHash, codeHash), gt(familyInvites.expiresAt, now()))).returning().get();
      if (!used) throw new AppError(410, 'bad_code', 'That code is wrong, was already used or has expired. Ask for a new one.');
      tx.insert(familyMembers).values({ userId: user.id, familyId: used.familyId, owner: false, joinedAt: now() }).run();
    }, { behavior: 'immediate' });
    throttle.passed(req.ip, `family ${user.id}`);
    return reply.code(204).send();
  });

  app.post('/family/leave', (req, reply) => {
    const { userId } = mine(req);
    db.transaction((tx) => leaveFamily(tx, userId), { behavior: 'immediate' });
    return reply.code(204).send();
  });

  app.delete<{ Params: { id: string } }>('/family/members/:id', (req, reply) => {
    const me = owned(req);
    if (req.params.id === me.userId) throw new AppError(409, 'self', 'To go yourself, leave the family.');
    const gone = db.delete(familyMembers).where(and(eq(familyMembers.userId, req.params.id), eq(familyMembers.familyId, me.familyId))).run();
    if (!gone.changes) throw notFound();
    // A code sent to them earlier mustn't let them back in.
    db.delete(familyInvites).where(eq(familyInvites.familyId, me.familyId)).run();
    return reply.code(204).send();
  });
}
