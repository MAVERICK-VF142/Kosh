import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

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
  /** The key shared with the person's authenticator app. Null when they don't use one. */
  totpSecret: text('totp_secret'),
  /** The half minute of the last code used, so each code works once. */
  totpStep: integer('totp_step'),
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

/**
 * Accounts, categories, payments and checkpoints: one whole record each, checked by @kosh/core
 * before it's stored. `seq` rises with every change a person makes, so a device can ask "what's new
 * since 41?". A deleted record keeps its row with no body, for good, so it can't come back.
 */
export const records = sqliteTable(
  'records',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    kind: text('kind', { enum: ['account', 'category', 'group', 'checkpoint', 'savedCard', 'repeat', 'budget'] }).notNull(),
    version: integer('version').notNull(),
    seq: integer('seq').notNull(),
    body: text('body', { mode: 'json' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] }), uniqueIndex('records_seq').on(t.userId, t.seq)],
);

/** Every version there ever was. Only ever added to, except saved cards, which keep only the latest. */
export const revisions = sqliteTable(
  'revisions',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    recordId: text('record_id').notNull(),
    version: integer('version').notNull(),
    at: time('at').notNull(),
    device: text('device').notNull(),
    body: text('body', { mode: 'json' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.recordId, t.version] })],
);

/** Changes already made, with their answers, so one sent twice is done once. */
export const ops = sqliteTable(
  'ops',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    opId: text('op_id').notNull(),
    version: integer('version').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.opId] })],
);
