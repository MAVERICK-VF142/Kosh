import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PASSWORD, testServer, WEB } from './helpers';

let s: Awaited<ReturnType<typeof testServer>>;
beforeEach(async () => void (s = await testServer()));
afterEach(() => s.stop());

const credentials = { email: 'admin@kosh.test', password: PASSWORD, deviceName: 'Laptop' };

describe('signing in', () => {
  it('gives the website a locked-down cookie and no token', async () => {
    const res = await s.call('POST', '/auth/login', { body: credentials, headers: { origin: WEB } });
    expect(res.json()).toEqual({ user: expect.objectContaining({ email: 'admin@kosh.test', role: 'admin' }) });
    expect(res.headers['set-cookie']).toMatch(/^__Host-kosh=\S+; Max-Age=\d+; Path=\/; HttpOnly; Secure; SameSite=Strict$/);
  });

  it('gives the app a token and no cookie', async () => {
    const res = await s.call('POST', '/auth/login', { body: { ...credentials, email: 'Admin@Kosh.test' } });
    expect(res.json().token).toHaveLength(43);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect((await s.call('GET', '/auth/me', { token: res.json().token })).statusCode).toBe(200);
  });

  it('answers the same for a wrong password and an unknown email', async () => {
    const a = await s.call('POST', '/auth/login', { body: { ...credentials, password: 'wrong' } });
    const b = await s.call('POST', '/auth/login', { body: { ...credentials, email: 'no@kosh.test' } });
    expect([a.statusCode, a.body]).toEqual([b.statusCode, b.body]);
    expect(a.statusCode).toBe(401);
  });

  it('stops after five wrong passwords and lets you back in later', async () => {
    for (let i = 0; i < 5; i++) await s.call('POST', '/auth/login', { body: { ...credentials, password: 'wrong' } });
    expect((await s.call('POST', '/auth/login', { body: credentials })).statusCode).toBe(429);
    s.clock.now += 16 * 60_000;
    expect((await s.call('POST', '/auth/login', { body: credentials })).statusCode).toBe(200);
  });

  it('expires after 90 unused days, and use extends it', async () => {
    const token = await s.login();
    s.clock.now += 60 * 86_400_000;
    expect((await s.call('GET', '/auth/me', { token })).statusCode).toBe(200);
    s.clock.now += 60 * 86_400_000;
    expect((await s.call('GET', '/auth/me', { token })).statusCode).toBe(200);
    s.clock.now += 91 * 86_400_000;
    expect((await s.call('GET', '/auth/me', { token })).statusCode).toBe(401);
  });

  it('never stores the token itself', async () => {
    const token = await s.login();
    expect(JSON.stringify(s.db.$client.prepare('select * from devices').all())).not.toContain(token);
  });
});

describe('guessing', () => {
  it('checks at most five of twenty wrong passwords sent at the same moment', async () => {
    const all = await Promise.all(Array.from({ length: 20 }, () => s.call('POST', '/auth/login', { body: { ...credentials, password: 'wrong' } })));
    expect(all.filter((r) => r.statusCode === 401)).toHaveLength(5);
    expect(all.filter((r) => r.statusCode === 429)).toHaveLength(15);
  });
});

describe('requests from other sites', () => {
  it('are refused, with or without the cookie', async () => {
    const res = await s.call('POST', '/auth/login', { body: credentials, headers: { origin: WEB } });
    const cookie = String(res.headers['set-cookie']).split(';')[0]!;
    const from = (origin?: string) => s.app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: { cookie, ...(origin ? { origin } : {}) } });
    expect((await from('https://evil.test')).statusCode).toBe(403);
    expect((await from()).statusCode).toBe(403);
    expect((await from(WEB)).statusCode).toBe(204);
  });

  it('get no CORS permission', async () => {
    const res = await s.app.inject({ url: '/api/v1/auth/me', headers: { origin: 'https://evil.test' } });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('joining', () => {
  it('needs an invite, which works once', async () => {
    const admin = await s.login();
    const { code } = (await s.call('POST', '/admin/invites', { token: admin })).json();
    const body = { code, email: 'a@kosh.test', name: 'A', password: PASSWORD, deviceName: 'Phone' };
    expect((await s.call('POST', '/auth/signup', { body: { ...body, code: 'x'.repeat(43) } })).statusCode).toBe(410);
    const joined = await s.call('POST', '/auth/signup', { body });
    expect(joined.statusCode).toBe(201);
    expect(joined.json().user.role).toBe('member');
    expect((await s.call('POST', '/auth/signup', { body: { ...body, email: 'b@kosh.test' } })).statusCode).toBe(410);
  });

  it('lets only one of two people using the same invite at once in', async () => {
    const { code } = (await s.call('POST', '/admin/invites', { token: await s.login() })).json();
    const all = await Promise.all(
      ['a', 'b'].map((n) => s.call('POST', '/auth/signup', { body: { code, email: `${n}@kosh.test`, name: n, password: PASSWORD, deviceName: 'P' } })),
    );
    expect(all.map((r) => r.statusCode).sort()).toEqual([201, 410]);
  });

  it('fails when the invite is over 7 days old, or the email is taken without using the invite up', async () => {
    const admin = await s.login();
    const { code } = (await s.call('POST', '/admin/invites', { token: admin })).json();
    const body = { code, email: 'admin@kosh.test', name: 'A', password: PASSWORD, deviceName: 'Phone' };
    expect((await s.call('POST', '/auth/signup', { body })).statusCode).toBe(409);
    expect((await s.call('POST', '/auth/signup', { body: { ...body, email: 'a@kosh.test' } })).statusCode).toBe(201);
    const old = (await s.call('POST', '/admin/invites', { token: admin })).json();
    s.clock.now += 8 * 86_400_000;
    expect((await s.call('POST', '/auth/signup', { body: { ...body, code: old.code, email: 'c@kosh.test' } })).statusCode).toBe(410);
  });
});

describe('passwords', () => {
  it('changing it signs out the other devices only', async () => {
    const [here, there] = [await s.login(), await s.login()];
    const change = (current: string) => s.call('POST', '/auth/password', { token: here, body: { current, password: 'another long one' } });
    expect((await change('wrong')).statusCode).toBe(403);
    expect((await change(PASSWORD)).statusCode).toBe(204);
    expect((await s.call('GET', '/auth/me', { token: here })).statusCode).toBe(200);
    expect((await s.call('GET', '/auth/me', { token: there })).statusCode).toBe(401);
  });

  it('a reset link works once, signs everyone out, and an invite is not a reset link', async () => {
    const admin = await s.login();
    const { token, user } = await s.join(admin, 'a@kosh.test');
    const invite = (await s.call('POST', '/admin/invites', { token: admin })).json();
    const { code } = (await s.call('POST', `/admin/users/${user.id}/reset`, { token: admin })).json();
    const reset = (c: string) => s.call('POST', '/auth/reset', { body: { code: c, password: 'brand new password' } });
    expect((await reset(invite.code)).statusCode).toBe(410);
    expect((await reset(code)).statusCode).toBe(204);
    expect((await reset(code)).statusCode).toBe(410);
    expect((await s.call('GET', '/auth/me', { token })).statusCode).toBe(401);
    expect(await s.login('a@kosh.test', 'brand new password')).toBeTruthy();
  });

  it('refuses ones that are easy to guess', async () => {
    const { code } = (await s.call('POST', '/admin/invites', { token: await s.login() })).json();
    const body = { code, email: 'a@kosh.test', name: 'A', password: 'Password@123', deviceName: 'Phone' };
    const res = await s.call('POST', '/auth/signup', { body });
    expect([res.statusCode, res.json().error.message]).toEqual([400, expect.stringContaining('first people guess')]);
  });

  it('a recovery code gets you back in once, however it is typed', async () => {
    const { code } = (await s.call('POST', '/admin/invites', { token: await s.login() })).json();
    const joined = (await s.call('POST', '/auth/signup', { body: { code, email: 'a@kosh.test', name: 'A', password: PASSWORD, deviceName: 'P' } })).json();
    expect(joined.recoveryCode).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$/);
    const recover = (recoveryCode: string) => s.call('POST', '/auth/recover', { body: { email: 'a@kosh.test', recoveryCode, password: 'brand new password' } });
    expect((await recover('AAAAA-AAAAA-AAAAA-AAAAA')).statusCode).toBe(401);
    const typed = joined.recoveryCode.toLowerCase().replaceAll('-', ' ');
    const res = await recover(typed);
    expect([res.statusCode, res.json().recoveryCode === joined.recoveryCode]).toEqual([200, false]);
    expect((await recover(typed)).statusCode).toBe(401);
    expect((await s.call('GET', '/auth/me', { token: joined.token })).statusCode).toBe(401);
    expect(await s.login('a@kosh.test', 'brand new password')).toBeTruthy();
  });

  it("tells every device about an admin's reset, even after another device dismissed it", async () => {
    const admin = await s.login();
    const { user } = await s.join(admin, 'a@kosh.test');
    const { code } = (await s.call('POST', `/admin/users/${user.id}/reset`, { token: admin })).json();
    await s.call('POST', '/auth/reset', { body: { code, password: 'brand new password' } });
    const [first, second] = [await s.login('a@kosh.test', 'brand new password'), await s.login('a@kosh.test', 'brand new password')];
    const told = async (token: string) => (await s.call('GET', '/auth/me', { token })).json().adminResetAt !== null;
    expect(await told(first)).toBe(true);
    await s.call('POST', '/auth/reset-seen', { token: first });
    expect([await told(first), await told(second)]).toEqual([false, true]);
  });
});
