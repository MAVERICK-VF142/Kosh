import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const time = (name: string) => integer(name); // milliseconds, UTC

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['admin', 'member'] }).notNull(),
  /** Lets someone back in without the admin. Hashed; null until one is made. */
  recoveryHash: text('recovery_hash'),
  adminResetAt: time('admin_reset_at'),
  blockedAt: time('blocked_at'),
  createdAt: time('created_at').notNull(),
});

export const devices = sqliteTable(
  'devices',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: time('created_at').notNull(),
    lastSeenAt: time('last_seen_at').notNull(),
    expiresAt: time('expires_at').notNull(),
    /** When this device was told about an admin's password reset. */
    resetSeenAt: time('reset_seen_at'),
  },
  (t) => [index('devices_user').on(t.userId)],
);

/** One-time links: `invite` lets someone join, `reset` lets `userId` choose a new password. */
export const invites = sqliteTable('invites', {
  id: text('id').primaryKey(),
  kind: text('kind', { enum: ['invite', 'reset'] }).notNull(),
  codeHash: text('code_hash').notNull().unique(),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: time('expires_at').notNull(),
  usedAt: time('used_at'),
});

/** `epoch` changes whenever a backup is restored, so phones know to send back what the backup lacks. */
export const meta = sqliteTable('meta', { key: text('key').primaryKey(), value: text('value').notNull() });
