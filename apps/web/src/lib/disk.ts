import type { Disk, SavedState, StoredRecord } from '@kosh/core';

/** The few things needed from a SQLite database, so tests can use Node's. */
export interface Sql {
  execute(statements: string): Promise<unknown>;
  query(statement: string): Promise<Record<string, unknown>[]>;
  /** All of it or none of it. */
  together(set: { statement: string; values: unknown[] }[]): Promise<unknown>;
}

export async function sqlDisk(sql: Sql): Promise<Disk> {
  await sql.execute(`
    CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS state (one INTEGER PRIMARY KEY CHECK (one = 1), json TEXT NOT NULL);`);
  return {
    async load() {
      const [state] = await sql.query('SELECT json FROM state');
      if (!state) return null;
      const records = await sql.query('SELECT json FROM records');
      return { state: JSON.parse(String(state.json)) as SavedState, records: records.map((r) => JSON.parse(String(r.json)) as StoredRecord) };
    },
    async save({ records, state, replaceAll }) {
      await sql.together([
        ...(replaceAll ? [{ statement: 'DELETE FROM records WHERE id <> ?', values: [''] }] : []),
        ...records.map((r) => ({ statement: 'INSERT INTO records (id, json) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET json = excluded.json', values: [r.id, JSON.stringify(r)] })),
        { statement: 'INSERT INTO state (one, json) VALUES (?, ?) ON CONFLICT (one) DO UPDATE SET json = excluded.json', values: [1, JSON.stringify(state)] },
      ]);
    },
  };
}
