import { randomUUID } from 'node:crypto';
import {
  authenticatorBody,
  changePasswordBody,
  confirmBody,
  loginBody,
  recoverBody,
  resetBody,
  signupBody,
  type Device,
  type Me,
  type RecoveryCode,
  type SignedIn,
} from '@kosh/core';
import { and, count, desc, eq, gt, isNull, lt, or } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Context } from '../app';
import { checkPassword, hashPassword } from '../auth/passwords';
import {
  codeWorks,
  endOtherSessions,
  hashRecoveryCode,
  newRecoveryCode,
  SESSION_LIFE,
  startSession,
  useCode,
  type DeviceRow,
  type User,
} from '../auth/sessions';
import { matchCode } from '../auth/totp';
import { devices, users } from '../db/schema';
import { AppError, notFound } from '../errors';
import { familyOf, leaveFamily } from './family';

const badCode = () => new AppError(410, 'bad_code', "This link was already used or has expired. Ask your admin for a new one.");
const wrongPassword = () => new AppError(403, 'wrong_password', 'That password is wrong.');
const emailTaken = () => new AppError(409, 'email_taken', 'That email already has an account. Sign in instead.');

export const publicUser = ({ id, email, name, role }: User) => ({ id, email, name, role });
export function authRoutes(app: FastifyInstance, ctx: Context) {
  const { db, now, throttle, config } = ctx;
  /** Every device is told once, so whoever used the reset can't hide it from the owner's other devices. */
  const me = (user: User, device?: DeviceRow): Me => ({
    ...publicUser(user),
    family: familyOf(db, user.id),
    authenticator: user.totpSecret !== null,
    adminResetAt: user.adminResetAt && user.adminResetAt > (device?.resetSeenAt ?? 0) ? user.adminResetAt : null,
  });
  const strict = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

  function signIn(req: FastifyRequest, reply: FastifyReply, user: User, deviceName: string): SignedIn {
    const token = startSession(db, user.id, deviceName, now());
    if (req.headers.origin && config.APP_ORIGINS.includes(req.headers.origin)) return { user: me(user), token };
    reply.setCookie(ctx.cookie.name, token, { ...ctx.cookie.options, maxAge: SESSION_LIFE / 1000 });
    return { user: me(user) };
  }

  app.post('/auth/login', strict, async (req, reply) => {
    const body = loginBody.parse(req.body);
    throttle.attempt(req.ip, body.email);
    const user = db.select().from(users).where(eq(users.email, body.email)).get();
    if (!(await checkPassword(user?.passwordHash, body.password)) || !user) {
      throw new AppError(401, 'wrong_login', 'That email or password is wrong.');
    }
    if (user.blockedAt) throw new AppError(403, 'blocked', 'This account is blocked. Ask your admin.');
    if (user.totpSecret) {
      if (!body.code) throw new AppError(401, 'code_needed', 'Enter the code from your authenticator app.');
      const step = matchCode(user.totpSecret, body.code, now(), user.totpStep ?? 0);
      // The condition makes two sign-ins with one code at the same moment impossible.
      const unused = and(eq(users.id, user.id), or(isNull(users.totpStep), lt(users.totpStep, step ?? 0)));
      if (step === null || !db.update(users).set({ totpStep: step }).where(unused).run().changes) {
        throw new AppError(401, 'wrong_code', 'That code is wrong or was already used. Wait for the next one.');
      }
    }
    throttle.passed(req.ip, body.email);
    return signIn(req, reply, user, body.deviceName);
  });

  app.post('/auth/signup', strict, async (req, reply): Promise<SignedIn & RecoveryCode> => {
    const body = signupBody.parse(req.body);
    // Checked before the slow hash, so a made-up code costs nothing.
    if (!codeWorks(db, 'invite', body.code, now())) throw badCode();
    const passwordHash = await hashPassword(body.password);
    const recoveryCode = newRecoveryCode();
    const user = db.transaction((tx) => {
      if (tx.select({ id: users.id }).from(users).where(eq(users.email, body.email)).get()) throw emailTaken();
      if (!useCode(tx, 'invite', body.code, now())) throw badCode();
      return tx
        .insert(users)
        .values({ id: randomUUID(), email: body.email, name: body.name, passwordHash, recoveryHash: hashRecoveryCode(recoveryCode), role: 'member', createdAt: now() })
        .returning()
        .get();
    });
    reply.code(201);
    return { ...signIn(req, reply, user, body.deviceName), recoveryCode };
  });

  app.post('/auth/reset', strict, async (req, reply) => {
    const body = resetBody.parse(req.body);
    if (!codeWorks(db, 'reset', body.code, now())) throw badCode();
    const passwordHash = await hashPassword(body.password);
    db.transaction((tx) => {
      const used = useCode(tx, 'reset', body.code, now());
      if (!used?.userId) throw badCode();
      tx.update(users).set({ passwordHash, adminResetAt: now() }).where(eq(users.id, used.userId)).run();
      tx.delete(devices).where(eq(devices.userId, used.userId)).run(); // whoever was in is out
    });
    return reply.code(204).send();
  });

  /** Back in without the admin. The code is replaced, so it works once. Also the way in after losing the authenticator app. */
  app.post('/auth/recover', strict, async (req): Promise<RecoveryCode> => {
    const body = recoverBody.parse(req.body);
    throttle.attempt(req.ip, body.email);
    const byCode = and(eq(users.email, body.email), eq(users.recoveryHash, hashRecoveryCode(body.recoveryCode)), isNull(users.blockedAt));
    const wrong = () => new AppError(401, 'wrong_recovery', 'That email or recovery code is wrong.');
    if (!db.select({ id: users.id }).from(users).where(byCode).get()) throw wrong();
    const passwordHash = await hashPassword(body.password);
    const recoveryCode = newRecoveryCode();
    db.transaction((tx) => {
      const user = tx.update(users).set({ passwordHash, recoveryHash: hashRecoveryCode(recoveryCode), totpSecret: null, totpStep: null }).where(byCode).returning().get();
      if (!user) throw wrong();
      tx.delete(devices).where(eq(devices.userId, user.id)).run();
    });
    throttle.passed(req.ip, body.email);
    return { recoveryCode };
  });

  app.get('/auth/me', (req) => {
    const { user, device } = ctx.session(req);
    return me(user, device);
  });

  app.post('/auth/reset-seen', (req, reply) => {
    db.update(devices).set({ resetSeenAt: now() }).where(eq(devices.id, ctx.session(req).deviceId)).run();
    return reply.code(204).send();
  });

  app.post('/auth/logout', (req, reply) => {
    const { deviceId } = ctx.session(req);
    db.delete(devices).where(eq(devices.id, deviceId)).run();
    return reply.clearCookie(ctx.cookie.name, ctx.cookie.options).code(204).send();
  });

  /** Asks for the password again before something serious, with the same limit on guesses as signing in. */
  async function confirm(req: FastifyRequest, user: User, password: string) {
    throttle.attempt(req.ip, user.email);
    if (await checkPassword(user.passwordHash, password)) return throttle.passed(req.ip, user.email);
    throw wrongPassword();
  }

  app.post('/auth/password', strict, async (req, reply) => {
    const { user, deviceId } = ctx.session(req);
    const body = changePasswordBody.parse(req.body);
    await confirm(req, user, body.current);
    const passwordHash = await hashPassword(body.password);
    db.update(users).set({ passwordHash }).where(eq(users.id, user.id)).run();
    endOtherSessions(db, user.id, deviceId);
    return reply.code(204).send();
  });

  app.post('/auth/recovery-code', strict, async (req): Promise<RecoveryCode> => {
    const { user } = ctx.session(req);
    await confirm(req, user, confirmBody.parse(req.body).password);
    const recoveryCode = newRecoveryCode();
    db.update(users).set({ recoveryHash: hashRecoveryCode(recoveryCode) }).where(eq(users.id, user.id)).run();
    return { recoveryCode };
  });

  app.post('/auth/authenticator', strict, async (req, reply) => {
    const { user, deviceId } = ctx.session(req);
    const body = authenticatorBody.parse(req.body);
    await confirm(req, user, body.password);
    const step = matchCode(body.secret, body.code, now(), 0);
    if (step === null) throw new AppError(400, 'wrong_code', "That code doesn't match. Check that your phone's clock is right, then try the next code.");
    db.update(users).set({ totpSecret: body.secret, totpStep: step }).where(eq(users.id, user.id)).run();
    endOtherSessions(db, user.id, deviceId); // they signed in without a code
    return reply.code(204).send();
  });

  app.post('/auth/authenticator/off', strict, async (req, reply) => {
    const { user } = ctx.session(req);
    await confirm(req, user, confirmBody.parse(req.body).password);
    db.update(users).set({ totpSecret: null, totpStep: null }).where(eq(users.id, user.id)).run();
    return reply.code(204).send();
  });

  app.post('/auth/delete-account', strict, async (req, reply) => {
    const { user } = ctx.session(req);
    await confirm(req, user, confirmBody.parse(req.body).password);
    db.transaction((tx) => {
      if (user.role === 'admin') {
        const admins = tx.select({ n: count() }).from(users).where(and(eq(users.role, 'admin'), isNull(users.blockedAt))).get()!.n;
        if (admins < 2) throw new AppError(409, 'last_admin', "You're the only admin, so this account can't be deleted.");
      }
      leaveFamily(tx, user.id);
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
