import type { Me, SignedIn } from '@kosh/core';
import { QueryClient, useQuery } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { api, ApiFailure, forget, keep, remember } from './api';

const retry = (count: number, err: Error) => err instanceof ApiFailure && (err.status === 0 || err.status >= 500) && count < 2;

export const queries = new QueryClient({
  // 'always': by default, saving would wait for the internet, but Kosh saves on the device first.
  defaultOptions: { queries: { retry, staleTime: 30_000, networkMode: 'always' }, mutations: { networkMode: 'always' } },
});

/** The signed-in person, or null when nobody is. */
export const useMe = () =>
  useQuery({
    queryKey: ['me'],
    queryFn: () =>
      api<Me>('GET', '/auth/me').then((me) => (void keep(me), me)).catch((err: unknown) => {
        if (err instanceof ApiFailure && (err.status === 401 || err.code === 'no_server')) return null;
        throw err;
      }),
  });

/** Nothing of the person before may stay. 'me' is changed, not removed: the screen is watching it. */
function become(me: Me | null) {
  queries.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  queries.setQueryData<Me | null>(['me'], me);
}

export async function signedIn(result: SignedIn) {
  await remember(result);
  await keep(result.user);
  become(result.user);
}

export async function signedOut() {
  await forget();
  become(null);
}

/** On a phone, starts as the person who was here last, so Kosh opens without internet. */
export const startAs = (me: Me | null) => me && queries.setQueryData<Me | null>(['me'], me, { updatedAt: 1 });

/** Pages inside the app take the person from here: it's never empty, not even while signing out. */
export const SignedInAs = createContext<Me | null>(null);
export const useSignedIn = () => useContext(SignedInAs)!;
