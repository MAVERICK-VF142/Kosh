import { z } from 'zod';
import type { Bodies, Kind } from './records';

/** One change made on a device. `opId` is made once, so sending it twice changes nothing twice. */
export const opSchema = z.strictObject({
  opId: z.uuid(),
  kind: z.enum(['account', 'category', 'group', 'checkpoint', 'savedCard', 'repeat', 'budget']),
  id: z.uuid(),
  /** The version this change was made on top of; 0 for something new. */
  base: z.number().int().min(0),
  /** The whole new record, or null to delete it. */
  body: z.unknown(),
  /** Only when putting back what a restored server lost: the version it had. */
  version: z.number().int().min(1).max(1e9).optional(),
});
export const syncBody = z.strictObject({
  /** The server this device last knew. If it was restored since, nothing is applied until the device has looked again. */
  epoch: z.string().max(60).nullable(),
  /** Send everything after this. 0 for all of it. */
  after: z.number().int().min(0),
  ops: z.array(opSchema).max(100),
});
export interface Op<K extends Kind = Kind> {
  opId: string;
  kind: K;
  id: string;
  base: number;
  body: Bodies[K] | null;
  version?: number;
}

export type StoredRecord = { [K in Kind]: { kind: K; id: string; version: number; seq: number; body: Bodies[K] | null } }[Kind];
export type OpResult =
  | { opId: string; status: 'ok'; version: number }
  /** Changed elsewhere first. Nothing was saved; the person chooses. */
  | { opId: string; status: 'conflict'; current: StoredRecord | null }
  | { opId: string; status: 'refused'; message: string };
export interface SyncReply {
  /** Changes when the server is restored from a backup. */
  epoch: string;
  results: OpResult[];
  changes: StoredRecord[];
  /** Pass as `after` next time. */
  next: number;
  more: boolean;
}
export interface Revision {
  version: number;
  at: number;
  device: string;
  body: unknown;
}
