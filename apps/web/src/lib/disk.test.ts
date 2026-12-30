/// <reference types="node" />
import { memoryDisk, newId, type Disk, type StoredRecord } from '@kosh/core';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { sqlDisk, type Sql } from './disk';

function nodeSql(db: DatabaseSync): Sql {
  return {
    execute: async (s) => db.exec(s),
    query: async (s) => db.prepare(s).all() as Record<string, unknown>[],
    together: async (set) => {
      db.exec('BEGIN');
      try {
        for (const { statement, values } of set) db.prepare(statement).run(...(values as string[]));
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
}
const record = (version: number, id = newId()): StoredRecord => ({ kind: 'category', id, version, seq: version, body: { name: "Chai's ☕", kind: 'expense', archived: false } });
const state = (after: number) => ({ epoch: 'e', after, outbox: [], clashes: [] });

it('gives back exactly what was saved, like the memory one, after closing too', async () => {
  const db = new DatabaseSync(':memory:');
  const [a, b] = [record(1), record(2)];
  const sorted = async (d: Disk) => {
    const all = await d.load();
    return all && { ...all, records: all.records.sort((x, y) => (x.id < y.id ? -1 : 1)) };
  };
  const [real, memory] = [await sqlDisk(nodeSql(db)), memoryDisk()];
  expect(await real.load()).toBeNull();
  for (const d of [real, memory]) {
    await d.save({ records: [a, b], state: state(2), replaceAll: false });
    await d.save({ records: [{ ...a, version: 3, body: null } as StoredRecord], state: state(3), replaceAll: false });
  }
  expect(await sorted(await sqlDisk(nodeSql(db)))).toEqual(await sorted(memory));
  await real.save({ records: [b], state: state(9), replaceAll: true });
  expect(await real.load()).toEqual({ records: [b], state: state(9) });
});

it('a save that fails half way changes nothing', async () => {
  const disk = await sqlDisk(nodeSql(new DatabaseSync(':memory:')));
  const a = record(1);
  await disk.save({ records: [a], state: state(1), replaceAll: false });
  const bad = { ...record(2), id: null as unknown as string };
  await expect(disk.save({ records: [{ ...a, version: 2 }, bad], state: state(2), replaceAll: true })).rejects.toThrow();
  expect(await disk.load()).toEqual({ records: [a], state: state(1) });
});
