import { randomUUID } from 'node:crypto';
import type { Account, Family, Op, SyncReply } from '@kosh/core';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { PASSWORD, testServer } from './helpers';

let s: Awaited<ReturnType<typeof testServer>>;
type Someone = { token: string; user: { id: string } };
let admin: string, a: Someone, b: Someone, c: Someone;
beforeEach(async () => {
  s = await testServer();
  admin = await s.login();
  [a, b, c] = [await s.join(admin, 'a@kosh.test'), await s.join(admin, 'b@kosh.test'), await s.join(admin, 'c@kosh.test')];
});
afterEach(() => s.stop());

const account = (name: string): Account => ({ name, kind: 'cash', digits: null, note: 100, openingPaise: 0, openingOn: '2026-12-01', limitPaise: null, statementDay: null, dueDay: null, archived: false });
const add = (name: string, id: string = randomUUID()): Op => ({ opId: randomUUID(), kind: 'account', id, base: 0, body: account(name) });
const sync = (who: Someone, path: string, ops: Op[] = [], after = 0) => s.call('POST', `${path}/sync`, { token: who.token, body: { epoch: null, after, ops } });
const names = (r: SyncReply) => r.changes.map((x) => (x.body as Account).name);
const start = async (who: Someone) => {
  expect((await s.call('POST', '/family', { token: who.token, body: { name: 'Home' } })).statusCode).toBe(204);
  return (await s.call('GET', '/auth/me', { token: who.token })).json().family.id as string;
};
const code = async (who: Someone) => (await s.call('POST', '/family/invite', { token: who.token })).json().code as string;
const enter = async (who: Someone, typed: string) => (await s.call('POST', '/family/join', { token: who.token, body: { code: typed } })).statusCode;
const count = (table: string) => (s.db.$client.prepare(`select count(*) n from ${table}`).get() as { n: number }).n;

it('shares the family book and nothing else', async () => {
  const family = await start(a);
  expect(await enter(b, (await code(a)).toLowerCase())).toBe(204);
  await sync(a, '', [add('Private')]);
  await sync(a, `/families/${family}`, [add('Kitchen cash')]);

  expect(names((await sync(b, `/families/${family}`)).json())).toEqual(['Kitchen cash']);
  expect(names((await sync(b, '')).json())).toEqual([]);
  expect(names((await sync(a, '')).json())).toEqual(['Private']);
  expect((await sync(c, `/families/${family}`)).statusCode).toBe(403);
  // A person's id isn't a family's, and the admin has no way in either.
  expect((await sync(b, `/families/${a.user.id}`)).statusCode).toBe(403);
  expect((await s.call('POST', `/families/${family}/sync`, { token: admin, body: { epoch: null, after: 0, ops: [] } })).statusCode).toBe(403);
});

it('signs each change with the person, and only the family sees them', async () => {
  const family = await start(a);
  await enter(b, await code(a));
  const id = randomUUID();
  await sync(b, `/families/${family}`, [add('Joint', id)]);
  const history = (who: Someone, path: string) => s.call('GET', `${path}/records/${id}/history`, { token: who.token });
  expect((await history(a, `/families/${family}`)).json()).toMatchObject([{ version: 1, device: 'Someone' }]);
  expect((await history(b, '')).statusCode).toBe(404);
  expect((await history(c, `/families/${family}`)).statusCode).toBe(403);
});

it('says so when two people change the same thing', async () => {
  const family = await start(a);
  await enter(b, await code(a));
  const op = add('Joint');
  await sync(a, `/families/${family}`, [op]);
  const change = (name: string): Op => ({ ...op, opId: randomUUID(), base: 1, body: account(name) });
  expect((await sync(a, `/families/${family}`, [change('A')])).json().results[0].status).toBe('ok');
  expect((await sync(b, `/families/${family}`, [change('B')])).json().results[0]).toMatchObject({ status: 'conflict', current: { body: { name: 'A' } } });
});

it('never takes saved cards', async () => {
  const family = await start(a);
  const card = { name: 'Visa', type: 'debit', network: 'visa', digits: '1111', salt: 'a'.repeat(22), iv: 'b'.repeat(16), locked: 'c'.repeat(60) } as const;
  const op: Op = { opId: randomUUID(), kind: 'savedCard', id: randomUUID(), base: 0, body: card };
  expect((await sync(a, `/families/${family}`, [op])).json().results[0].status).toBe('refused');
  expect((await sync(a, '', [op])).json().results[0].status).toBe('ok');
});

it('uses each code once, for a week, and one family each', async () => {
  await start(a);
  const [first, second] = [await code(a), await code(a)];
  expect(await enter(b, first)).toBe(204);
  expect(await enter(c, first)).toBe(410);
  expect(await enter(b, second)).toBe(409);
  expect((await s.call('POST', '/family', { token: b.token, body: { name: 'Other' } })).statusCode).toBe(409);
  s.clock.now += 8 * 86_400_000;
  expect(await enter(c, second)).toBe(410);
});

it('only the owner invites and removes, and removed means out', async () => {
  const family = await start(a);
  await enter(b, await code(a));
  const spare = await code(a);
  expect((await s.call('POST', '/family/invite', { token: b.token })).statusCode).toBe(403);
  expect((await s.call('DELETE', `/family/members/${a.user.id}`, { token: b.token })).statusCode).toBe(403);
  expect((await s.call('DELETE', `/family/members/${c.user.id}`, { token: a.token })).statusCode).toBe(404);
  expect((await s.call('DELETE', `/family/members/${b.user.id}`, { token: a.token })).statusCode).toBe(204);
  expect((await sync(b, `/families/${family}`, [add('Late')])).json()).toMatchObject({ error: { code: 'no_family' } });
  expect((await s.call('GET', '/auth/me', { token: b.token })).json().family).toBeNull();
  expect(await enter(b, spare)).toBe(410);
  expect((await s.call('GET', '/family', { token: b.token })).statusCode).toBe(404);
});

it('passes on the family when its owner goes, and ends it with the last person', async () => {
  const family = await start(a);
  await sync(a, `/families/${family}`, [add('Joint')]);
  s.clock.now += 1000;
  await enter(b, await code(a));
  await s.call('POST', '/auth/delete-account', { token: a.token, body: { password: PASSWORD } });
  const left = (await s.call('GET', '/family', { token: b.token })).json() as Family;
  expect(left.members).toMatchObject([{ id: b.user.id, owner: true }]);
  expect(names((await sync(b, `/families/${family}`)).json())).toEqual(['Joint']);
  expect((await s.call('POST', '/family/leave', { token: b.token })).statusCode).toBe(204);
  for (const t of ['families', 'family_members', 'family_records', 'family_revisions', 'family_ops']) expect([t, count(t)]).toEqual([t, 0]);
});
