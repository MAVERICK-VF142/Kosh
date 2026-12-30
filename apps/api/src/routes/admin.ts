import type { CodeLink, ServerUser } from '@kosh/core';
import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Context } from '../app';
import { createCode, endOtherSessions } from '../auth/sessions';
import { users } from '../db/schema';
import { AppError, notFound } from '../errors';
import { publicUser } from './auth';

type ById = { Params: { id: string } };

/** People, never their money: nothing here may return financial data. */
export function adminRoutes(app: FastifyInstance, { db, now, session }: Context) {
  const admin = (req: FastifyRequest) => {
    const { user } = session(req);
    if (user.role !== 'admin') throw notFound();
    return user;
  };
  const target = (id: string) => {
    const user = db.select().from(users).where(eq(users.id, id)).get();
    if (!user) throw notFound();
    return user;
  };

  app.get('/admin/users', (req): ServerUser[] => {
    admin(req);
    return db
      .select()
      .from(users)
      .orderBy(asc(users.createdAt))
      .all()
      .map((u) => ({ ...publicUser(u), createdAt: u.createdAt, blocked: u.blockedAt !== null }));
  });

  app.post('/admin/invites', (req, reply): CodeLink => {
    const me = admin(req);
    reply.code(201);
    return createCode(db, { kind: 'invite', createdBy: me.id }, now());
  });

  app.post<ById>('/admin/users/:id/reset', (req, reply): CodeLink => {
    const me = admin(req);
    const user = target(req.params.id);
    reply.code(201);
    return createCode(db, { kind: 'reset', createdBy: me.id, userId: user.id }, now());
  });

  app.post<ById>('/admin/users/:id/block', (req, reply) => {
    const me = admin(req);
    const user = target(req.params.id);
    if (user.id === me.id) throw new AppError(409, 'self', "You can't block yourself.");
    db.update(users).set({ blockedAt: now() }).where(eq(users.id, user.id)).run();
    endOtherSessions(db, user.id);
    return reply.code(204).send();
  });

  app.post<ById>('/admin/users/:id/unblock', (req, reply) => {
    admin(req);
    db.update(users).set({ blockedAt: null }).where(eq(users.id, target(req.params.id).id)).run();
    return reply.code(204).send();
  });
}
