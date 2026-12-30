import { afterEach, beforeEach, expect, it } from 'vitest';
import { codeFor, matchCode } from '../src/auth/totp';
import { PASSWORD, testServer } from './helpers';

const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
let s: Awaited<ReturnType<typeof testServer>>;
let token: string;
let email: string;
let recovery: string;
beforeEach(async () => {
  s = await testServer();
  email = 'a@kosh.test';
  const joined = await s.join(await s.login(), email);
  ({ token } = joined);
  recovery = (joined as unknown as { recoveryCode: string }).recoveryCode;
});
afterEach(() => s.stop());

const code = (steps = 0) => codeFor(secret, Math.floor(s.clock.now / 30_000) + steps);
const signIn = (c?: string, password = PASSWORD) => s.call('POST', '/auth/login', { body: { email, password, deviceName: 'P', ...(c && { code: c }) } });
const turnOn = (c = code(), password = PASSWORD) => s.call('POST', '/auth/authenticator', { token, body: { password, secret, code: c } });
const later = (minutes = 1) => void (s.clock.now += minutes * 60_000);

it('matches the published examples', () => {
  const key = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890", RFC 6238
  expect([59, 1111111109, 20000000000].map((t) => codeFor(key, Math.floor(t / 30)))).toEqual(['287082', '081804', '353130']);
  expect(matchCode(key, '287082', 59_000, 0)).toBe(1);
  expect(matchCode(key, '287082', 59_000, 1)).toBeNull();
});

it('asks for a code after the right password only, and takes each code once', async () => {
  expect((await turnOn('000000')).statusCode).toBe(400);
  expect((await turnOn(code(), 'wrong')).statusCode).toBe(403);
  expect((await turnOn()).statusCode).toBe(204);
  expect((await s.call('GET', '/auth/me', { token })).json().authenticator).toBe(true);
  later();
  expect((await signIn(undefined, 'wrong')).json().error.code).toBe('wrong_login');
  expect((await signIn()).json().error.code).toBe('code_needed');
  const now = code();
  const both = await Promise.all([signIn(now), signIn(now)]);
  expect(both.map((r) => r.statusCode).sort()).toEqual([200, 401]);
  later();
  expect((await signIn(`${code().slice(0, 3)} ${code().slice(3)}`)).statusCode).toBe(200);
});

it('guesses are limited, even with the right password', async () => {
  await turnOn();
  later();
  const wrong = String((Number(code()) + 1) % 1_000_000).padStart(6, '0');
  const answers = [];
  for (let i = 0; i < 8; i++) answers.push((await signIn(wrong)).statusCode);
  expect(answers).toContain(429);
  expect((await signIn(code())).statusCode).toBe(429);
});

it('turning it on signs out other devices; turning it off needs the password', async () => {
  const other = await s.login(email);
  await turnOn();
  expect((await s.call('GET', '/auth/me', { token: other })).statusCode).toBe(401);
  const off = (password: string) => s.call('POST', '/auth/authenticator/off', { token, body: { password } });
  expect((await off('wrong')).statusCode).toBe(403);
  expect((await off(PASSWORD)).statusCode).toBe(204);
  expect((await signIn()).statusCode).toBe(200);
});

it("an admin's reset link doesn't remove it; the owner's recovery code does", async () => {
  await turnOn();
  later();
  const admin = await s.login();
  const id = (await s.call('GET', '/auth/me', { token })).json().id;
  const { code: link } = (await s.call('POST', `/admin/users/${id}/reset`, { token: admin })).json();
  await s.call('POST', '/auth/reset', { body: { code: link, password: 'copper lantern nine' } });
  expect((await signIn(undefined, 'copper lantern nine')).json().error.code).toBe('code_needed');
  await s.call('POST', '/auth/recover', { body: { email, recoveryCode: recovery, password: 'silver kettle four' } });
  expect((await signIn(undefined, 'silver kettle four')).statusCode).toBe(200);
});
