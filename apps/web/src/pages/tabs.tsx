import type { Me } from '@kosh/core';
import { Link } from '@tanstack/react-router';
import { Pattern } from '../components/Note';
import { Page } from '../components/ui';
import { useMe } from '../lib/session';

const month = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'Asia/Kolkata' });

const Avatar = ({ me }: { me: Me }) => (
  <Link to="/settings" aria-label="Settings" className="grid size-12 place-items-center rounded-full bg-surface text-lg font-semibold">
    {[...me.name][0]?.toUpperCase()}
  </Link>
);

/** A note that hasn't been printed yet. */
const Blank = ({ seed, title, text }: { seed: string; title: string; text: string }) => (
  <div className="relative overflow-hidden rounded-note border-2 border-dashed border-muted px-5 pt-5 pb-24">
    <Pattern seed={seed} className="opacity-25" />
    <div className="relative max-w-64">
      <h2>{title}</h2>
      <p className="mt-1 text-muted">{text}</p>
    </div>
  </div>
);

export function Home() {
  const me = useMe().data!;
  return (
    <Page title={month.format(new Date())} action={<Avatar me={me} />}>
      <Blank seed={me.id} title="No accounts yet" text="Adding banks, cards and cash comes in the next update. Each one becomes a note here." />
    </Page>
  );
}

export const Activity = () => (
  <Page title="Activity">
    <Blank seed="activity" title="Nothing to show yet" text="Everything you spend, receive and move will be listed here by day." />
  </Page>
);

export const People = () => (
  <Page title="People">
    <Blank seed="people" title="Nobody owes anyone" text="Money you lend or borrow will be listed here by person." />
  </Page>
);

export const Accounts = () => (
  <Page title="Accounts">
    <Blank seed="accounts" title="No accounts yet" text="Your banks, cards, wallets and cash will be listed here." />
  </Page>
);
