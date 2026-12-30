import { newId, type Account, type Group, type SyncReply } from '@kosh/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testServer } from './helpers';

let s: Awaited<ReturnType<typeof testServer>>;
let admin: string;
let me: string;
beforeEach(async () => {
  s = await testServer();
  admin = await s.login();
  me = (await s.join(admin, 'a@kosh.test')).token;
});
afterEach(() => s.stop());

const bank: Account = { name: 'HDFC', kind: 'bank', digits: null, note: 500, openingPaise: 0, openingOn: '2026-01-01', limitPaise: null, statementDay: null, dueDay: null, archived: false };
const spend = (from: string, paise = 50_000, more: Partial<Group> = {}): Group => ({
  on: '2026-03-10', at: null, payee: 'Shop', note: '', status: 'posted', refs: [], refundOf: null, lines: [{ from, to: null, paise, category: 'food', adjustment: false }], ...more,
});
const op = (kind: string, id: string, base: number, body: unknown, opId = newId()) => ({ opId, kind, id, base, body });
const sync = async (ops: object[] = [], after = 0, token = me): Promise<SyncReply> => {
  const res = await s.call('POST', '/sync', { token, body: { epoch: null, after, ops } });
  expect(res.statusCode).toBe(200);
  return res.json();
};
const account = async (token = me) => {
  const id = newId();
  expect((await sync([op('account', id, 0, bank)], 0, token)).results[0]!.status).toBe('ok');
  return id;
};

describe('sync', () => {
  it('keeps only the latest version of a saved card, and nothing of a deleted one', async () => {
    const card = (locked: string) => ({ name: 'HDFC', type: 'debit', network: 'visa', digits: '1111', salt: 'a'.repeat(22), iv: 'b'.repeat(16), locked });
    const id = newId();
    const bodies = () => s.db.$client.prepare('select body from revisions where record_id = ?').all(id);
    expect((await sync([op('savedCard', id, 0, card('x'.repeat(60))), op('savedCard', id, 1, card('y'.repeat(60)))])).results.map((r) => r.status)).toEqual(['ok', 'ok']);
    expect(bodies()).toHaveLength(1);
    expect(JSON.stringify(bodies())).not.toContain('xxxx');
    expect((await sync([op('savedCard', id, 2, null)])).results[0]!.status).toBe('ok');
    expect(bodies()).toEqual([{ body: null }]);
    // A number sent unlocked by mistake is never stored.
    expect((await sync([op('savedCard', newId(), 0, { ...card('z'.repeat(60)), number: '4111111111111111' })])).results[0]!.status).toBe('refused');
  });

  it('saves in order within one request and hands it all to another device', async () => {
    const [a, g] = [newId(), newId()];
    const first = await sync([op('account', a, 0, bank), op('group', g, 0, spend(a))]);
    expect(first.results.map((r) => r.status)).toEqual(['ok', 'ok']);
    const other = await sync([], 0, await s.login('a@kosh.test'));
    expect(other.changes.map((c) => [c.id, c.version, c.seq])).toEqual([[a, 1, 1], [g, 1, 2]]);
    expect((await sync([], other.next)).changes).toEqual([]);
  });

  it('the same change sent twice, or twenty times at once, is made once', async () => {
    const a = await account();
    const change = op('group', newId(), 0, spend(a));
    const all = await Promise.all(Array.from({ length: 20 }, () => sync([change])));
    expect(all.every((r) => r.results[0]!.status === 'ok')).toBe(true);
    expect((await sync()).changes).toHaveLength(2);
    expect(s.db.$client.prepare('select count(*) n from revisions').get()).toEqual({ n: 2 });
  });

  it('a change made on an old version saves nothing and shows the current one', async () => {
    const a = await account();
    const g = newId();
    await sync([op('group', g, 0, spend(a))]);
    await sync([op('group', g, 1, spend(a, 60_000))]);
    const [late] = (await sync([op('group', g, 1, spend(a, 5000))])).results;
    expect(late).toMatchObject({ status: 'conflict', current: { version: 2, body: { lines: [{ paise: 60_000 }] } } });
    expect((await sync([op('group', g, 1, null)])).results[0]!.status).toBe('conflict');
  });

  it('a deleted payment stays deleted, tells other devices, and can be brought back on purpose', async () => {
    const a = await account();
    const g = newId();
    const { next } = await sync([op('group', g, 0, spend(a))]);
    await sync([op('group', g, 1, null)]);
    expect((await sync([], next)).changes).toMatchObject([{ id: g, version: 2, body: null }]);
    expect((await sync([op('group', g, 0, spend(a))])).results[0]!.status).toBe('conflict');
    expect((await sync([op('group', g, 2, spend(a))])).results[0]).toMatchObject({ status: 'ok', version: 3 });
    const history = (await s.call('GET', `/records/${g}/history`, { token: me })).json();
    expect(history.map((h: { version: number; body: unknown; device: string }) => [h.version, h.body === null, h.device])).toEqual([[1, false, 'Phone'], [2, true, 'Phone'], [3, false, 'Phone']]);
  });

  it('refuses what breaks the books, one by one, and still saves the rest', async () => {
    const a = await account();
    const good = newId();
    const tries = [
      op('group', newId(), 0, spend(a, 0)), op('group', newId(), 0, spend(a, 1.5)), op('group', newId(), 0, spend(newId())),
      op('group', newId(), 0, spend(a, 100, { on: '2025-12-31' })), op('group', newId(), 0, { ...spend(a), extra: 1 }), op('group', a, 1, spend(a)),
      op('checkpoint', newId(), 0, { account: newId(), on: '2026-03-31', bankPaise: 1 }), op('group', newId(), 0, null), op('group', good, 0, spend(a)),
    ];
    const { results } = await sync(tries);
    expect(results.map((r) => r.status)).toEqual([...Array(8).fill('refused'), 'ok']);
    const more = await sync([op('account', a, 1, null), op('account', a, 1, { ...bank, openingOn: '2026-06-01' }), op('account', a, 1, { ...bank, name: 'HDFC salary' })]);
    expect(more.results.map((r) => r.status)).toEqual(['refused', 'refused', 'ok']);
  });

  // 601 saves, each waiting for the disk: slow on a busy machine
  it('sends a long history in pages', { timeout: 20_000 }, async () => {
    const a = await account();
    for (let i = 0; i < 6; i++) await sync(Array.from({ length: 100 }, () => op('group', newId(), 0, spend(a))));
    const first = await sync();
    const second = await sync([], first.next);
    expect([first.changes.length, first.more, second.changes.length, second.more]).toEqual([500, true, 101, false]);
  });
});

describe("other people's money", () => {
  it('is never sent, changed, used or read, even with the right id', async () => {
    const [a, g] = [await account(), newId()];
    await sync([op('group', g, 0, spend(a))]);
    for (const token of [admin, (await s.join(admin, 'b@kosh.test')).token]) {
      expect((await sync([], 0, token)).changes).toEqual([]);
      const theirs = await sync([op('group', newId(), 0, spend(a)), op('group', g, 1, null), op('checkpoint', newId(), 0, { account: a, on: '2026-03-31', bankPaise: 1 })], 0, token);
      expect(theirs.results.map((r) => r.status)).toEqual(['refused', 'conflict', 'refused']);
      expect(JSON.stringify(theirs)).not.toContain('Shop');
      expect((await s.call('GET', `/records/${g}/history`, { token })).statusCode).toBe(404);
    }
    expect((await sync()).changes).toHaveLength(2);
  });

  it('goes when the account is deleted', async () => {
    const { token, user } = await s.join(admin, 'c@kosh.test');
    const a = await account(token);
    await sync([op('group', newId(), 0, spend(a))], 0, token);
    await s.call('POST', '/auth/delete-account', { token, body: { password: 'correct horse battery' } });
    for (const t of ['records', 'revisions', 'ops']) expect(s.db.$client.prepare(`select count(*) n from ${t} where user_id = ?`).get(user.id)).toEqual({ n: 0 });
  });
});
