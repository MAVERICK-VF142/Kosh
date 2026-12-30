import { useNavigate, useRouter, type LinkProps } from '@tanstack/react-router';
import { draft, type Draft } from './ui-state';

/** Back to where the person came from, or to `home` when this page was opened directly. */
export function useBack(home: LinkProps['to'], params?: { id: string }) {
  const router = useRouter();
  return () => (router.history.canGoBack() ? router.history.back() : void router.navigate({ to: home, params, replace: true } as Parameters<typeof router.navigate>[0]));
}

/** Opens the page for a new payment with this much filled in. */
export function useAddPayment() {
  const go = useNavigate();
  return (start: Draft, replace = false) => {
    draft.set(start);
    void go({ to: '/add', replace });
  };
}
