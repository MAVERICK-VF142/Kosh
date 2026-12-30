import { randomUUID } from 'node:crypto';
import type { InjectOptions } from 'fastify';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/auth/passwords';
import { readConfig } from '../src/config';
import { openDb } from '../src/db';
import { users } from '../src/db/schema';

export const WEB = 'https://kosh.test';
export const APP = 'https://localhost';
export const PASSWORD = 'correct horse battery';

// The slow part of every test, so it's done once.
const adminHash = hashPassword(PASSWORD);

export async function testServer() {
  const { db, close } = openDb(':memory:');
  const clock = { now: Date.UTC(2027, 0, 1) };
  const config = readConfig({ PUBLIC_ORIGIN: WEB, LOG_LEVEL: 'silent' });
  const app = await buildApp({ db, config, now: () => clock.now });
  db.insert(users)
    .values({ id: randomUUID(), email: 'admin@kosh.test', name: 'Admin', passwordHash: await adminHash, role: 'admin', createdAt: clock.now })
    .run();

  const call = (method: InjectOptions['method'], url: string, o: { token?: string; body?: object; headers?: Record<string, string> } = {}) =>
    app.inject({
      method,
      url: `/api/v1${url}`,
      headers: { origin: APP, ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...o.headers },
      ...(o.body ? { payload: o.body } : {}),
    });
  const login = async (email = 'admin@kosh.test', password = PASSWORD) =>
    (await call('POST', '/auth/login', { body: { email, password, deviceName: 'Phone' } })).json().token as string;
  const join = async (adminToken: string, email: string) => {
    const { code } = (await call('POST', '/admin/invites', { token: adminToken })).json();
    const res = await call('POST', '/auth/signup', { body: { code, email, name: 'Someone', password: PASSWORD, deviceName: 'Phone' } });
    return res.json() as { token: string; user: { id: string } };
  };
  return { app, db, clock, call, login, join, stop: async () => (await app.close(), close()) };
}
