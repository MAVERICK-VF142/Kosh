import { afterEach, beforeEach, expect, it } from 'vitest';
import { PASSWORD, testServer } from './helpers';

let s: Awaited<ReturnType<typeof testServer>>;
beforeEach(async () => void (s = await testServer()));
afterEach(() => s.stop());

it("a user can't see or sign out someone else's device", async () => {
  const admin = await s.login();
  const [a, b] = [await s.join(admin, 'a@kosh.test'), await s.join(admin, 'b@kosh.test')];
  const mine = (await s.call('GET', '/devices', { token: a.token })).json();
  expect(mine).toHaveLength(1);
  expect((await s.call('DELETE', `/devices/${mine[0].id}`, { token: b.token })).statusCode).toBe(404);
  expect((await s.call('DELETE', `/devices/${mine[0].id}`, { token: admin })).statusCode).toBe(404);
  expect((await s.call('GET', '/auth/me', { token: a.token })).statusCode).toBe(200);
});

it('every route except joining and signing in refuses strangers', async () => {
  const open = ['/auth/login', '/auth/signup', '/auth/reset', '/auth/recover'];
  const closed = [
    ['GET', '/auth/me'], ['POST', '/auth/logout'], ['POST', '/auth/password'], ['POST', '/auth/delete-account'],
    ['POST', '/auth/recovery-code'], ['POST', '/auth/reset-seen'],
    ['POST', '/auth/authenticator'], ['POST', '/auth/authenticator/off'],
    ['POST', '/sync'], ['GET', '/records/x/history'],
    ['POST', '/families/x/sync'], ['GET', '/families/x/records/x/history'],
    ['GET', '/family'], ['POST', '/family'], ['POST', '/family/invite'], ['POST', '/family/join'], ['POST', '/family/leave'], ['DELETE', '/family/members/x'],
    ['GET', '/devices'], ['DELETE', '/devices/x'], ['GET', '/admin/users'], ['POST', '/admin/invites'],
    ['POST', '/admin/users/x/reset'], ['POST', '/admin/users/x/block'], ['POST', '/admin/users/x/unblock'],
  ] as const;
  for (const [method, url] of closed) expect([url, (await s.call(method, url)).statusCode]).toEqual([url, 401]);
  // Fails when a route is added without listing it here.
  const total = s.app.printRoutes({ commonPrefix: false }).match(/\([A-Z, ]+\)/g)!.join().match(/GET|POST|PUT|DELETE|PATCH/g)!.length;
  expect(total).toBe(open.length + closed.length + 1); // + /ready
});

it('members get nothing from admin routes', async () => {
  const { token, user } = await s.join(await s.login(), 'a@kosh.test');
  for (const [method, url] of [
    ['GET', '/admin/users'], ['POST', '/admin/invites'], ['POST', `/admin/users/${user.id}/reset`],
    ['POST', `/admin/users/${user.id}/block`], ['POST', `/admin/users/${user.id}/unblock`],
  ] as const) expect((await s.call(method, url, { token })).statusCode).toBe(404);
});

it('blocking works at once and can be undone', async () => {
  const admin = await s.login();
  const { token, user } = await s.join(admin, 'a@kosh.test');
  await s.call('POST', `/admin/users/${user.id}/block`, { token: admin });
  expect((await s.call('GET', '/auth/me', { token })).statusCode).toBe(401);
  expect((await s.call('POST', '/auth/login', { body: { email: 'a@kosh.test', password: PASSWORD, deviceName: 'P' } })).statusCode).toBe(403);
  await s.call('POST', `/admin/users/${user.id}/unblock`, { token: admin });
  expect(await s.login('a@kosh.test')).toBeTruthy();
});

it('deleting an account needs the password, removes its rows, and never the last admin', async () => {
  const admin = await s.login();
  const { token, user } = await s.join(admin, 'a@kosh.test');
  const del = (t: string, password: string) => s.call('POST', '/auth/delete-account', { token: t, body: { password } });
  expect((await del(token, 'wrong')).statusCode).toBe(403);
  expect((await del(token, PASSWORD)).statusCode).toBe(204);
  expect(s.db.$client.prepare('select count(*) n from devices where user_id = ?').get(user.id)).toEqual({ n: 0 });
  expect((await del(admin, PASSWORD)).statusCode).toBe(409);
});
