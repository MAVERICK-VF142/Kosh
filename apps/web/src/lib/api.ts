import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { Capacitor } from '@capacitor/core';
import type { ApiError, Me, SignedIn } from '@kosh/core';
import { cleanServer } from './address';

/**
 * The website talks to its own address and is known by a cookie it can't read. The Android app
 * talks to the server the person chose and keeps its token in storage sealed by Android Keystore.
 */
export const isApp = Capacitor.isNativePlatform();

const BUILT_IN = cleanServer(import.meta.env.VITE_SERVER ?? '');
let server = isApp ? (localStorage.getItem('server') ?? BUILT_IN) : location.origin;
let token: string | null = null;

export const getServer = () => server;
export async function setServer(next: string) {
  if (!isApp || next === server) return;
  await forget(); // a token belongs to one server and is never sent to another
  server = next;
  localStorage.setItem('server', next);
}

/** Reads the saved token. Called once, before the first screen. */
export async function restore(): Promise<Me | null> {
  if (!isApp) return null;
  try {
    token = await SecureStorage.getItem('token');
    const me = token && (await SecureStorage.getItem('me'));
    return me ? (JSON.parse(me) as Me) : null;
  } catch {
    await forget(); // unreadable, for example after the phone's lock was reset: sign in again
    return null;
  }
}
export async function keep(me: Me) {
  if (isApp && token) await SecureStorage.setItem('me', JSON.stringify(me)).catch(() => undefined);
}
export async function remember(result: SignedIn) {
  if (!isApp || !result.token) return;
  token = result.token;
  await SecureStorage.setItem('token', result.token);
}
export async function forget() {
  token = null;
  if (!isApp) return;
  for (const key of ['token', 'me']) await SecureStorage.removeItem(key).catch(() => undefined);
}

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T = void>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: object): Promise<T> {
  if (!server) throw new ApiFailure(0, 'no_server', 'Enter your server address first.');
  let res: Response;
  try {
    res = await fetch(`${isApp ? server : ''}/api/v1${path}`, {
      method,
      headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : null,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiFailure(0, 'offline', "Can't reach the server. Check your internet and try again.");
  }
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as T | ApiError | null;
  if (res.ok && data !== null) return data as T;
  const error = (data as ApiError | null)?.error;
  throw new ApiFailure(res.status, error?.code ?? 'unknown', error?.message ?? "The server didn't answer properly. Try again in a moment.");
}

export function deviceName(): string {
  const ua = navigator.userAgent;
  const system = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone or iPad' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Linux';
  if (isApp) return `Kosh app, ${system}`;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${browser}, ${system}`;
}
