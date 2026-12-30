import type { Me } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Blank } from '../components/Note';
import { Button, Page, Problem } from '../components/ui';
import { api } from '../lib/api';
import { queries, useMe } from '../lib/session';

const month = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'Asia/Kolkata' });

const Avatar = ({ me }: { me: Me }) => (
  <Link to="/settings" aria-label="Settings" className="grid size-12 place-items-center rounded-full bg-surface text-lg font-semibold">
    {[...me.name][0]?.toUpperCase()}
  </Link>
);

const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

/** An admin can reset a password. The owner always hears about it, on every device. */
function ResetNotice({ at }: { at: number }) {
  const seen = useMutation({
    mutationFn: () => api('POST', '/auth/reset-seen'),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['me'] }),
  });
  return (
    <section className="mb-6 rounded-sheet border border-alert p-5">
      <h2>Your password was reset</h2>
      <p className="mt-1 mb-4 text-muted">
        The person who runs this server made a reset link, and it was used on {when.format(at)}. If that wasn't you, change your password in Settings and talk to them.
      </p>
      <Problem error={seen.error} />
      <Button look="quiet" busy={seen.isPending} onClick={() => seen.mutate()}>
        That was me
      </Button>
    </section>
  );
}

export function Home() {
  const me = useMe().data!;
  return (
    <Page title={month.format(new Date())} action={<Avatar me={me} />}>
      {me.adminResetAt && <ResetNotice at={me.adminResetAt} />}
      <Blank seed={me.id} colour={200} title="No accounts yet" text="Adding banks, cards and cash comes in the next update. Each one becomes a note here." />
    </Page>
  );
}

export const Activity = () => (
  <Page title="Activity">
    <Blank seed="activity" colour={50} title="Nothing to show yet" text="Everything you spend, receive and move will be listed here by day." />
  </Page>
);

export const People = () => (
  <Page title="People">
    <Blank seed="people" colour={2000} title="Nobody owes anyone" text="Money you lend or borrow will be listed here by person." />
  </Page>
);

export const Accounts = () => (
  <Page title="Accounts">
    <Blank seed="accounts" colour={500} title="No accounts yet" text="Your banks, cards, wallets and cash will be listed here." />
  </Page>
);
