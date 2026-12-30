import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema';

/** Beside this file in development, beside the bundle in the image. */
const migrationsFolder = fileURLToPath(new URL('./migrations', import.meta.url));

export function openDb(file: string) {
  const sqlite = new Database(file);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = FULL'); // a saved entry must survive a power cut
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');
  const db = drizzle(sqlite, { schema });
  if (!existsSync(migrationsFolder)) throw new Error(`Migrations not found in ${migrationsFolder}`);
  migrate(db, { migrationsFolder });
  sqlite.prepare("insert or ignore into meta (key, value) values ('epoch', ?)").run(randomUUID());
  return { db, sqlite, close: () => sqlite.close() };
}

export type Db = ReturnType<typeof openDb>['db'];
