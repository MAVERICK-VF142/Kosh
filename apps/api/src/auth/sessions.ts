import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt, isNull, lte, ne } from 'drizzle-orm';
import type { Db } from '../db';
import { devices, invites, users } from '../db/schema';

const DAY = 86_400_000;
export const SESSION_LIFE = 90 * DAY;

export const newSecret = () => randomBytes(32).toString('base64url');
/** Secrets are 256 random bits, so a plain hash is enough; only passwords need a slow one. */
export const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('hex');

// No I, L, O or U: easy to copy from paper. 32^20 is 100 random bits.
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function newRecoveryCode(): string {
  const chars = [...randomBytes(20)].map((b) => LETTERS[b % 32]).join('');
  return chars.match(/.{5}/g)!.join('-');
}
/** Case, spaces and dashes don't matter, nor do look-alike letters. */
export const hashRecoveryCode = (typed: string) =>
  hashSecret(typed.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'));

export type User = typeof users.$inferSelect;
export type DeviceRow = typeof devices.$inferSelect;
export interface Session {
  user: User;
  deviceId: string;
  device: DeviceRow;
}

export function startSession(db: Db, userId: string, name: string, now: number): string {
  const token = newSecret();
  db.delete(devices).where(and(eq(devices.userId, userId), lte(devices.expiresAt, now))).run();
  db.insert(devices)
    .values({ id: randomUUID(), userId, name, tokenHash: hashSecret(token), createdAt: now, lastSeenAt: now, expiresAt: now + SESSION_LIFE })
    .run();
  return token;
}

export function findSession(db: Db, token: string, now: number): Session | null {
  const row = db
    .select({ user: users, device: devices })
    .from(devices)
    .innerJoin(users, eq(users.id, devices.userId))
    .where(and(eq(devices.tokenHash, hashSecret(token)), gt(devices.expiresAt, now), isNull(users.blockedAt)))
    .get();
  if (!row) return null;
  // Using the app keeps you signed in. Written at most hourly, not on every request.
  if (now - row.device.lastSeenAt > 3_600_000) {
    db.update(devices).set({ lastSeenAt: now, expiresAt: now + SESSION_LIFE }).where(eq(devices.id, row.device.id)).run();
  }
  return { user: row.user, deviceId: row.device.id, device: row.device };
}

export const endOtherSessions = (db: Db, userId: string, keepDeviceId?: string) =>
  db
    .delete(devices)
    .where(and(eq(devices.userId, userId), keepDeviceId ? ne(devices.id, keepDeviceId) : undefined))
    .run();

export function createCode(db: Db, v: { kind: 'invite' | 'reset'; createdBy: string; userId?: string }, now: number) {
  const code = newSecret();
  const expiresAt = now + (v.kind === 'invite' ? 7 * DAY : DAY);
  // A new reset link replaces the ones before it.
  if (v.userId) db.delete(invites).where(and(eq(invites.kind, v.kind), eq(invites.userId, v.userId))).run();
  db.insert(invites).values({ id: randomUUID(), codeHash: hashSecret(code), expiresAt, ...v }).run();
  return { code, expiresAt };
}

const usable = (kind: 'invite' | 'reset', code: string, now: number) =>
  and(eq(invites.codeHash, hashSecret(code)), eq(invites.kind, kind), isNull(invites.usedAt), gt(invites.expiresAt, now));

export const codeWorks = (db: Db, kind: 'invite' | 'reset', code: string, now: number) =>
  db.select({ id: invites.id }).from(invites).where(usable(kind, code, now)).get() !== undefined;

/** Marks the code used and returns it, or undefined if it was already used, expired or never existed. */
export const useCode = (db: Pick<Db, 'update'>, kind: 'invite' | 'reset', code: string, now: number) =>
  db.update(invites).set({ usedAt: now }).where(usable(kind, code, now)).returning().get();
