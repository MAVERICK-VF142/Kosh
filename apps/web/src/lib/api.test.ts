import { beforeEach, expect, it, vi } from 'vitest';

const sealed = new Map<string, string>();
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@aparajita/capacitor-secure-storage', () => ({
  SecureStorage: {
    getItem: (k: string) => Promise.resolve(sealed.get(k) ?? null),
    setItem: (k: string, v: string) => Promise.resolve(void sealed.set(k, v)),
    removeItem: (k: string) => Promise.resolve(sealed.delete(k)),
  },
}));
const OURS = 'https://kosh.example.com';
const saved = new Map<string, string>();
const open = async (builtIn: string) => {
  vi.resetModules();
  vi.stubEnv('VITE_SERVER', builtIn);
  return import('./api');
};
beforeEach(() => {
  saved.clear();
  sealed.clear();
  sealed.set('token', 't').set('me', '{"id":"1"}');
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) });
});

it('belongs to its own server and never asks for one', async () => {
  const app = await open(OURS);
  expect([app.asksServer, app.getServer()]).toEqual([false, OURS]);
  expect(await app.restore()).toEqual({ id: '1' });
  await app.setServer(OURS);
  await expect(app.setServer('https://other.example.com')).rejects.toThrow('another Kosh server');
  expect(sealed.get('token')).toBe('t');
});

it('stays signed in after an update, unless it was on another server', async () => {
  saved.set('server', OURS);
  expect(await (await open(OURS)).restore()).toEqual({ id: '1' });
  saved.set('server', 'https://other.example.com');
  const app = await open(OURS);
  expect(await app.restore()).toBeNull();
  expect([app.getServer(), sealed.size, saved.size]).toEqual([OURS, 0, 0]);
});

it('asks when built without a server', async () => {
  const app = await open('');
  expect([app.asksServer, app.getServer()]).toEqual([true, null]);
});
