import type { Me, SignedIn } from '@kosh/core';
import { QueryClient, useQuery } from '@tanstack/react-query';
import { api, ApiFailure, forget, remember } from './api';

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
      api<Me>('GET', '/auth/me').catch((err: unknown) => {
        if (err instanceof ApiFailure && (err.status === 401 || err.code === 'no_server')) return null;
        throw err;
      }),
  });

export async function signedIn(result: SignedIn) {
  await remember(result);
  queries.clear(); // nothing of the person before may stay on screen
  queries.setQueryData<Me | null>(['me'], result.user);
}

export async function signedOut() {
  await forget();
  queries.clear();
  queries.setQueryData<Me | null>(['me'], null);
}
