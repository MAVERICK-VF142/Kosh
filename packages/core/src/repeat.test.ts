import { expect, it } from 'vitest';
import { newId } from './ids';
import { groupSchema, repeatSchema, type Group } from './records';
import { memoryDisk, Replica } from './replica';
import { moveOn, nextTime, repeatOf, timeId } from './repeat';

const rent = (on: string, paise = 1_500_000): Group => ({ on, at: null, payee: 'Rent', note: '', status: 'posted', refs: [], refundOf: null, lines: [{ from: newId(), to: null, paise, category: 'rent', adjustment: false }] });

it('comes back on the 31st after shorter months', () => {
  let r = repeatOf(rent('2026-12-31'), 'month');
  const days = [r.nextOn];
  for (let i = 0; i < 4; i++) days.push((r = moveOn(r)).nextOn);
  expect(days).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  expect(repeatSchema.parse(r)).toEqual(r);
});

it('knows weeks, years and leap days', () => {
  expect(nextTime({ every: 'week', day: 1 }, '2026-12-28')).toBe('2027-01-04');
  expect(nextTime({ every: 'year', day: 29 }, '2028-02-29')).toBe('2029-02-28');
  expect(nextTime({ every: 'year', day: 29 }, '2031-02-28')).toBe('2032-02-29');
});

it('remembers what was paid, but keeps its own day when paid late', () => {
  const r = repeatOf(rent('2026-11-05'), 'month');
  const next = moveOn(r, rent('2026-12-09', 1_600_000));
  expect([next.nextOn, next.lines[0]!.paise]).toEqual(['2027-01-05', 1_600_000]);
  expect(moveOn(r).lines).toEqual(r.lines);
});

it('gives each time one lasting id', () => {
  const id = newId();
  expect(timeId(id, '2027-01-05')).toBe(timeId(id, '2027-01-05'));
  expect(timeId(id, '2027-01-05')).not.toBe(timeId(id, '2027-02-05'));
  expect(groupSchema.shape.refundOf.safeParse(timeId(id, '2027-01-05')).success).toBe(true);
});

it('an older app keeps what it does not know, without failing', async () => {
  const future = { kind: 'holiday', id: newId(), version: 1, seq: 1, body: {} } as never;
  const r = await Replica.open(memoryDisk(), () => Promise.resolve({ epoch: 'e', results: [], changes: [future], next: 1, more: false }));
  await r.sync();
  expect(r.ready).toBe(true);
});
