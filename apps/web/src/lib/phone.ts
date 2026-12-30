import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import type { Disk } from '@kosh/core';
import { sqlDisk } from './disk';

/**
 * The phone's own copy: one encrypted database for each book of a person. The random key is made on this phone and
 * kept sealed by Android Keystore, so a copied file is useless.
 */
const sqlite = new SQLiteConnection(CapacitorSQLite);
const nameOf = (copy: string) => `kosh_${copy.replaceAll('-', '')}`;

let last: Promise<unknown> = Promise.resolve();
/** One at a time. Two at once on a new phone would each make a key, and the first book could never be opened again. */
export function openDisk(copy: string): Promise<Disk> {
  const next = last.then(() => openOne(copy));
  last = next.catch(() => undefined);
  return next;
}
async function openOne(copy: string): Promise<Disk> {
  const name = nameOf(copy);
  if (!(await sqlite.isSecretStored()).result) {
    const key = crypto.getRandomValues(new Uint8Array(32));
    await sqlite.setEncryptionSecret(Array.from(key, (b) => b.toString(16).padStart(2, '0')).join(''));
  }
  // The native side can remember a connection from before the page was reloaded.
  await sqlite.checkConnectionsConsistency().catch(() => undefined);
  const known = (await sqlite.isConnection(name, false)).result;
  const db = known ? await sqlite.retrieveConnection(name, false) : await sqlite.createConnection(name, true, 'secret', 1, false);
  await db.open();
  return sqlDisk({
    execute: (statements) => db.execute(statements),
    query: async (statement) => ((await db.query(statement)).values ?? []) as Record<string, unknown>[],
    together: (set) => db.executeSet(set, true),
  });
}

/** Removes one copy from this phone. */
export function wipeDisk(copy: string): Promise<void> {
  const next = last.then(() => wipeOne(copy));
  last = next.catch(() => undefined);
  return next;
}
async function wipeOne(copy: string) {
  const name = nameOf(copy);
  if ((await sqlite.isConnection(name, false)).result) await sqlite.closeConnection(name, false);
  if (!(await sqlite.isDatabase(name)).result) return;
  const db = await sqlite.createConnection(name, true, 'secret', 1, false);
  await db.open().catch(() => undefined);
  await db.delete();
  await sqlite.closeConnection(name, false).catch(() => undefined);
}
