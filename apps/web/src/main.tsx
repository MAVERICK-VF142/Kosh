import { QueryClientProvider } from '@tanstack/react-query';
import { createRootRoute, createRoute, createRouter, Navigate, Outlet, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Shell } from './components/Shell';
import { Button, Problem } from './components/ui';
import { restore } from './lib/api';
import './lib/theme';
import { queries, useMe } from './lib/session';
import { Join, Recover, Reset, SignIn } from './pages/entry';
import { Settings } from './pages/settings';
import { AccountPage } from './pages/account';
import { Home } from './pages/home';
import { Accounts, Activity, People } from './pages/tabs';
import './styles.css';

function SignedInOnly() {
  const me = useMe();
  if (me.data) return <Shell />;
  if (me.isError)
    return (
      <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-5 px-5">
        <Problem error={me.error} />
        <Button busy={me.isFetching} onClick={() => me.refetch()}>
          Try again
        </Button>
      </main>
    );
  if (me.isPending) return <p className="sr-only" role="status">Opening Kosh</p>;
  return <Navigate to="/sign-in" replace />;
}

function SignedOutOnly() {
  return useMe().data ? <Navigate to="/" replace /> : <SignIn />;
}

const root = createRootRoute({ component: Outlet, notFoundComponent: () => <Navigate to="/" replace /> });
const inside = createRoute({ getParentRoute: () => root, id: 'inside', component: SignedInOnly });
const router = createRouter({
  routeTree: root.addChildren([
    inside.addChildren([
      createRoute({ getParentRoute: () => inside, path: '/', component: Home }),
      createRoute({ getParentRoute: () => inside, path: '/activity', component: Activity }),
      createRoute({ getParentRoute: () => inside, path: '/people', component: People }),
      createRoute({ getParentRoute: () => inside, path: '/accounts', component: Accounts }),
      createRoute({ getParentRoute: () => inside, path: '/accounts/$id', component: AccountPage }),
      createRoute({ getParentRoute: () => inside, path: '/settings', component: Settings }),
    ]),
    createRoute({ getParentRoute: () => root, path: '/sign-in', component: SignedOutOnly }),
    createRoute({ getParentRoute: () => root, path: '/join', component: Join }),
    createRoute({ getParentRoute: () => root, path: '/recover', component: Recover }),
    createRoute({ getParentRoute: () => root, path: '/reset', component: Reset }),
  ]),
  scrollRestoration: true,
  defaultViewTransition: true,
});
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

await restore();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
