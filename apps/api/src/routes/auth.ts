import { randomUUID } from 'node:crypto';
import { changePasswordBody, deleteAccountBody, loginBody, resetBody, signupBody, type Device, type SignedIn } from '@kosh/core';
import { and, count, desc, eq, gt, isNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Context } from '../app';
import { checkPassword, hashPassword } from '../auth/passwords';
import { codeWorks, endOtherSessions, SESSION_LIFE, startSession, useCode, type User } from '../auth/sessions';
import { devices, users } from '../db/schema';
import { AppError, notFound } from '../errors';

const badCode = () => new AppError(410, 'bad_code', "This link was already used or has expired. Ask your admin for a new one.");
const wrongPassword = () => new AppError(403, 'wrong_password', 'That password is wrong.');
const emailTaken = () => new AppError(409, 'email_taken', 'That email already has an account. Sign in instead.');

export const publicUser = ({ id, email, name, role }: User) => ({ id, email, name, role });

export function authRoutes(app: FastifyInstance, ctx: Context) {
  const { db, now, throttle, config } = ctx;
  const strict = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

  function signIn(req: FastifyRequest, reply: FastifyReply, user: User, deviceName: string): SignedIn {
    const token = startSession(db, user.id, deviceName, now());
    if (req.headers.origin && config.APP_ORIGINS.includes(req.headers.origin)) return { user: publicUser(user), token };
    reply.setCookie(ctx.cookie.name, token, { ...ctx.cookie.options, maxAge: SESSION_LIFE / 1000 });
    return { user: publicUser(user) };
  }

  app.post('/auth/login', strict, async (req, reply) => {
    const body = loginBody.parse(req.body);
    throttle.check(req.ip, body.email);
    const user = db.select().from(users).where(eq(users.email, body.email)).get();
    if (!(await checkPassword(user?.passwordHash, body.password)) || !user) {
      throttle.failed(req.ip, body.email);
      throw new AppError(401, 'wrong_login', 'That email or password is wrong.');
    }
    if (user.blockedAt) throw new AppError(403, 'blocked', 'This account is blocked. Ask your admin.');
    throttle.passed(req.ip, body.email);
    return signIn(req, reply, user, body.deviceName);
  });

  app.post('/auth/signup', strict, async (req, reply) => {
    const body = signupBody.parse(req.body);
    // Checked before the slow hash, so a made-up code costs nothing.
    if (!codeWorks(db, 'invite', body.code, now())) throw badCode();
    const passwordHash = await hashPassword(body.password);
    const user = db.transaction((tx) => {
      if (tx.select({ id: users.id }).from(users).where(eq(users.email, body.email)).get()) throw emailTaken();
      if (!useCode(tx, 'invite', body.code, now())) throw badCode();
      return tx
        .insert(users)
        .values({ id: randomUUID(), email: body.email, name: body.name, passwordHash, role: 'member', createdAt: now() })
        .returning()
        .get();
    });
    reply.code(201);
    return signIn(req, reply, user, body.deviceName);
  });

  app.post('/auth/reset', strict, async (req, reply) => {
    const body = resetBody.parse(req.body);
    if (!codeWorks(db, 'reset', body.code, now())) throw badCode();
    const passwordHash = await hashPassword(body.password);
    db.transaction((tx) => {
      const used = useCode(tx, 'reset', body.code, now());
      if (!used?.userId) throw badCode();
      tx.update(users).set({ passwordHash }).where(eq(users.id, used.userId)).run();
      tx.delete(devices).where(eq(devices.userId, used.userId)).run(); // whoever was in is out
    });
    return reply.code(204).send();
  });

  app.get('/auth/me', (req) => publicUser(ctx.session(req).user));

  app.post('/auth/logout', (req, reply) => {
    const { deviceId } = ctx.session(req);
    db.delete(devices).where(eq(devices.id, deviceId)).run();
    return reply.clearCookie(ctx.cookie.name, ctx.cookie.options).code(204).send();
  });

  /** Asks for the password again before something serious, with the same limit on guesses as signing in. */
  async function confirm(req: FastifyRequest, user: User, password: string) {
    throttle.check(req.ip, user.email);
    if (await checkPassword(user.passwordHash, password)) return throttle.passed(req.ip, user.email);
    throttle.failed(req.ip, user.email);
    throw wrongPassword();
  }

  app.post('/auth/password', strict, async (req, reply) => {
    const { user, deviceId } = ctx.session(req);
    const body = changePasswordBody.parse(req.body);
    await confirm(req, user, body.current);
    const passwordHash = await hashPassword(body.next);
    db.update(users).set({ passwordHash }).where(eq(users.id, user.id)).run();
    endOtherSessions(db, user.id, deviceId);
    return reply.code(204).send();
  });

  app.post('/auth/delete-account', strict, async (req, reply) => {
    const { user } = ctx.session(req);
    await confirm(req, user, deleteAccountBody.parse(req.body).password);
    db.transaction((tx) => {
      if (user.role === 'admin') {
        const admins = tx.select({ n: count() }).from(users).where(and(eq(users.role, 'admin'), isNull(users.blockedAt))).get()!.n;
        if (admins < 2) throw new AppError(409, 'last_admin', "You're the only admin, so this account can't be deleted.");
      }
      tx.delete(users).where(eq(users.id, user.id)).run();
    });
    return reply.clearCookie(ctx.cookie.name, ctx.cookie.options).code(204).send();
  });

  app.get('/devices', (req): Device[] => {
    const { user, deviceId } = ctx.session(req);
    return db
      .select()
      .from(devices)
      .where(and(eq(devices.userId, user.id), gt(devices.expiresAt, now())))
      .orderBy(desc(devices.lastSeenAt))
      .all()
      .map(({ id, name, createdAt, lastSeenAt }) => ({ id, name, createdAt, lastSeenAt, current: id === deviceId }));
  });

  app.delete<{ Params: { id: string } }>('/devices/:id', (req, reply) => {
    const { user } = ctx.session(req);
    const gone = db.delete(devices).where(and(eq(devices.id, req.params.id), eq(devices.userId, user.id))).run();
    if (!gone.changes) throw notFound();
    return reply.code(204).send();
  });
}
