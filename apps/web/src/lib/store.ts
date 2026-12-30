import { useSyncExternalStore } from 'react';

/** One value shared by the whole app. */
export function store<T>(value: T) {
  const listeners = new Set<() => void>();
  const get = () => value;
  const subscribe = (tell: () => void) => {
    listeners.add(tell);
    return () => void listeners.delete(tell);
  };
  return {
    get,
    set(next: T) {
      value = next;
      listeners.forEach((tell) => tell());
    },
    use: () => useSyncExternalStore(subscribe, get),
  };
}
