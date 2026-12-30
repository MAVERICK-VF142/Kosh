import { QueryClientProvider, useMutation } from '@tanstack/react-query';
import { createRootRoute, createRoute, createRouter, Navigate, Outlet, RouterProvider } from '@tanstack/react-router';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Shell } from './components/Shell';
import { Button, Problem } from './components/ui';
import { restore } from './lib/api';
import './lib/theme';
import { listen } from './lib/inbox';
import { locked, unlock } from './lib/lock';
import { clearFiles } from './lib/save-file';
import { queries, SignedInAs, startAs, useMe } from './lib/session';
import { Join, Recover, Reset, SignIn } from './pages/entry';
import { CardPage, CardPasswordPage, CardsPage, EditCardPage, NewCardPage } from './pages/cards';
import * as family from './pages/family';
import * as forms from './pages/forms';
import { BudgetPage, BudgetsPage, SafePage } from './pages/plan';
import { RepeatPage, RepeatsPage } from './pages/repeats';
import { CategoryInsightPage, InsightsPage } from './pages/insights';
import { UnreadPage } from './pages/unread';
import { Settings } from './pages/settings';
import { AccountPage } from './pages/account';
import { Home } from './pages/home';
import { Accounts, Activity, People } from './pages/tabs';
import './styles.css';

function Locked() {
  const open = useMutation({ mutationFn: unlock });
  const { mutate } = open;
  useEffect(() => mutate(), [mutate]);
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-5 px-5">
      <h1>Kosh is locked</h1>
      <Problem error={open.error} />
      <Button busy={open.isPending} onClick={() => mutate()}>
        Unlock
      </Button>
    </main>
  );
}

function SignedInOnly() {
  const me = useMe();
  const shut = locked.use();
  if (me.data) return <SignedInAs value={me.data}>{shut ? <Locked /> : <Shell />}</SignedInAs>;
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

const withMonth = ({ month }: Record<string, unknown>): { month?: string } => (typeof month === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(month) ? { month } : {});
const root = createRootRoute({ component: Outlet, notFoundComponent: () => <Navigate to="/" replace /> });
const inside = createRoute({ getParentRoute: () => root, id: 'inside', component: SignedInOnly });
const books = createRoute({ getParentRoute: () => inside, id: 'books', component: forms.WithBooks });
const router = createRouter({
  routeTree: root.addChildren([
    inside.addChildren([
      createRoute({ getParentRoute: () => inside, path: '/', component: Home }),
      createRoute({ getParentRoute: () => inside, path: '/activity', component: Activity }),
      createRoute({ getParentRoute: () => inside, path: '/people', component: People }),
      createRoute({ getParentRoute: () => inside, path: '/accounts', component: Accounts }),
      createRoute({ getParentRoute: () => inside, path: '/accounts/$id', component: AccountPage }),
      createRoute({ getParentRoute: () => inside, path: '/settings', component: Settings }),
      createRoute({ getParentRoute: () => inside, path: '/settings/password', component: forms.PasswordPage }),
      createRoute({ getParentRoute: () => inside, path: '/settings/authenticator', component: forms.AuthenticatorPage }),
      createRoute({ getParentRoute: () => inside, path: '/settings/recovery-code', component: forms.RecoveryCodePage }),
      createRoute({ getParentRoute: () => inside, path: '/settings/delete-account', component: forms.DeleteAccountPage }),
      createRoute({ getParentRoute: () => inside, path: '/unread', component: UnreadPage }),
      createRoute({ getParentRoute: () => inside, path: '/family', component: family.FamilyPage }),
      createRoute({ getParentRoute: () => inside, path: '/family/join', component: family.JoinFamilyPage }),
      createRoute({ getParentRoute: () => inside, path: '/family/invite', component: family.InvitePage }),
      createRoute({ getParentRoute: () => inside, path: '/family/members/$id', component: family.RemoveMemberPage }),
      createRoute({ getParentRoute: () => inside, path: '/family/leave', component: family.LeavePage }),
      createRoute({ getParentRoute: () => inside, path: '/settings/link', component: forms.ShareLinkPage }),
      books.addChildren([
        createRoute({ getParentRoute: () => books, path: '/add', component: forms.AddPage }),
        createRoute({ getParentRoute: () => books, path: '/paste', component: forms.PastePage }),
        createRoute({ getParentRoute: () => books, path: '/review', component: forms.ClashPage }),
        createRoute({ getParentRoute: () => books, path: '/entries/$id', component: forms.PaymentPage }),
        createRoute({ getParentRoute: () => books, path: '/entries/$id/edit', component: forms.EditPaymentPage }),
        createRoute({ getParentRoute: () => books, path: '/entries/$id/refund', component: forms.RefundPage }),
        createRoute({ getParentRoute: () => books, path: '/accounts/new', component: forms.NewAccountPage }),
        createRoute({ getParentRoute: () => books, path: '/people/new', component: forms.NewPersonPage }),
        createRoute({ getParentRoute: () => books, path: '/accounts/$id/edit', component: forms.EditAccountPage }),
        createRoute({ getParentRoute: () => books, path: '/accounts/$id/match', component: forms.MatchPage }),
        createRoute({ getParentRoute: () => books, path: '/accounts/$id/import', component: forms.ImportPage }),
        createRoute({ getParentRoute: () => books, path: '/settings/categories/new', component: forms.NewCategoryPage }),
        createRoute({ getParentRoute: () => books, path: '/settings/categories/$id', component: forms.EditCategoryPage }),
        createRoute({ getParentRoute: () => books, path: '/safe', component: SafePage }),
        createRoute({ getParentRoute: () => books, path: '/insights', component: InsightsPage, validateSearch: withMonth }),
        createRoute({ getParentRoute: () => books, path: '/insights/$id', component: CategoryInsightPage, validateSearch: withMonth }),
        createRoute({ getParentRoute: () => books, path: '/budgets', component: BudgetsPage }),
        createRoute({ getParentRoute: () => books, path: '/budgets/$id', component: BudgetPage }),
        createRoute({ getParentRoute: () => books, path: '/repeats', component: RepeatsPage }),
        createRoute({ getParentRoute: () => books, path: '/repeats/$id', component: RepeatPage }),
        createRoute({ getParentRoute: () => books, path: '/cards', component: CardsPage }),
        createRoute({ getParentRoute: () => books, path: '/cards/new', component: NewCardPage }),
        createRoute({ getParentRoute: () => books, path: '/cards/password', component: CardPasswordPage }),
        createRoute({ getParentRoute: () => books, path: '/cards/$id', component: CardPage }),
        createRoute({ getParentRoute: () => books, path: '/cards/$id/edit', component: EditCardPage }),
      ]),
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

startAs(await restore());
void clearFiles();
void listen();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
