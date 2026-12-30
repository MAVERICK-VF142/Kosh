import type { CodeLink, Device, Me, ServerUser } from '@kosh/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, Field, Page, Problem, Sheet } from '../components/ui';
import { api, getServer, isApp } from '../lib/api';
import { queries, signedOut, useMe } from '../lib/session';

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-8">
    <h2 className="mb-2">{title}</h2>
    <div className="rounded-sheet bg-surface px-5 py-2">{children}</div>
  </section>
);

const Row = ({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) => (
  <li className="flex min-h-16 items-center justify-between gap-4 border-line py-2 not-last:border-b">
    <div className="min-w-0">
      <p className="truncate font-semibold">{title}</p>
      {detail && <p className="truncate text-sm text-muted">{detail}</p>}
    </div>
    {children}
  </li>
);

const RowButton = ({ label, about, ...rest }: { label: string; about: string; onClick: () => void; disabled?: boolean }) => (
  <button type="button" {...rest} aria-label={`${label}: ${about}`} className="min-h-12 shrink-0 px-2 font-semibold underline underline-offset-4 disabled:opacity-60">
    {label}
  </button>
);

function Devices() {
  const list = useQuery({ queryKey: ['devices'], queryFn: () => api<Device[]>('GET', '/devices') });
  const remove = useMutation({
    mutationFn: (id: string) => api('DELETE', `/devices/${id}`),
    onSettled: () => queries.invalidateQueries({ queryKey: ['devices'] }),
  });
  return (
    <Section title="Signed-in devices">
      <Problem error={list.error ?? remove.error} />
      {list.isPending && <p className="py-4 text-muted">Loading devices</p>}
      <ul>
        {list.data?.map((d) => (
          <Row key={d.id} title={d.name} detail={d.current ? 'This device' : `Last used ${day.format(d.lastSeenAt)}`}>
            {!d.current && <RowButton label="Sign out" about={d.name} disabled={remove.isPending} onClick={() => remove.mutate(d.id)} />}
          </Row>
        ))}
      </ul>
    </Section>
  );
}

interface Shared extends CodeLink {
  path: 'join' | 'reset';
  who: string;
}

function LinkSheet({ link, onClose }: { link: Shared; onClose: () => void }) {
  const url = `${getServer()}/${link.path}#${link.code}`;
  const [copied, setCopied] = useState(false);
  const copy = useMutation({
    mutationFn: async () => {
      await navigator.clipboard.writeText(url).catch(() => {
        throw new Error("Couldn't copy. Press and hold the link to copy it.");
      });
      setCopied(true);
    },
  });
  return (
    <Sheet title={link.path === 'join' ? 'Invite link' : `Reset link for ${link.who}`} onClose={onClose}>
      <p className="mb-4 text-muted">Send this privately. It works once, until {day.format(link.expiresAt)}, and won't be shown again.</p>
      <p className="mb-5 rounded-control border border-line p-4 break-all select-all">{url}</p>
      <Problem error={copy.error} />
      <Button className="w-full" onClick={() => copy.mutate()}>
        <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
      </Button>
    </Sheet>
  );
}

function ServerPeople({ me }: { me: Me }) {
  const [link, setLink] = useState<Shared | null>(null);
  const list = useQuery({ queryKey: ['users'], queryFn: () => api<ServerUser[]>('GET', '/admin/users') });
  const invite = useMutation({
    mutationFn: () => api<CodeLink>('POST', '/admin/invites'),
    onSuccess: (r) => setLink({ ...r, path: 'join', who: '' }),
  });
  const reset = useMutation({
    mutationFn: (u: ServerUser) => api<CodeLink>('POST', `/admin/users/${u.id}/reset`),
    onSuccess: (r, u) => setLink({ ...r, path: 'reset', who: u.name }),
  });
  const block = useMutation({
    mutationFn: (u: ServerUser) => api('POST', `/admin/users/${u.id}/${u.blocked ? 'unblock' : 'block'}`),
    onSettled: () => queries.invalidateQueries({ queryKey: ['users'] }),
  });
  return (
    <Section title="People on this server">
      <Problem error={list.error ?? invite.error ?? reset.error ?? block.error} />
      {list.isPending && <p className="py-4 text-muted">Loading people</p>}
      <ul>
        {list.data?.map((u) => (
          <Row key={u.id} title={u.name} detail={u.blocked ? 'Blocked' : u.email}>
            {u.id !== me.id && (
              <div className="flex shrink-0">
                <RowButton label="Reset" about={`password of ${u.name}`} disabled={reset.isPending} onClick={() => reset.mutate(u)} />
                <RowButton label={u.blocked ? 'Unblock' : 'Block'} about={u.name} disabled={block.isPending} onClick={() => block.mutate(u)} />
              </div>
            )}
          </Row>
        ))}
      </ul>
      <Button look="quiet" className="my-3 w-full" busy={invite.isPending} onClick={() => invite.mutate()}>
        Invite someone
      </Button>
      <p className="mb-3 text-sm text-muted">You can't see anyone else's money in Kosh, and they can't see yours.</p>
      {link && <LinkSheet link={link} onClose={() => setLink(null)} />}
    </Section>
  );
}

const field = (e: FormEvent<HTMLFormElement>, name: string) => String(new FormData(e.currentTarget).get(name));

function ChangePassword({ onClose }: { onClose: () => void }) {
  const save = useMutation({
    mutationFn: (v: { current: string; next: string }) => api('POST', '/auth/password', v),
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: ['devices'] });
      onClose();
    },
  });
  return (
    <Sheet title="Change password" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ current: field(e, 'current'), next: field(e, 'next') });
        }}
      >
        <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
        <Field label="New password" name="next" type="password" autoComplete="new-password" minLength={10} hint="At least 10 characters. Your other devices will be signed out." required />
        <Problem error={save.error} />
        <Button type="submit" className="w-full" busy={save.isPending}>
          Save password
        </Button>
      </form>
    </Sheet>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const remove = useMutation({
    mutationFn: (password: string) => api('POST', '/auth/delete-account', { password }),
    onSuccess: signedOut,
  });
  return (
    <Sheet title="Delete your account?" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          remove.mutate(field(e, 'password'));
        }}
      >
        <p>Everything you've added to Kosh is deleted. This can't be undone.</p>
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <Problem error={remove.error} />
        <Button type="submit" look="danger" className="w-full" busy={remove.isPending}>
          Delete account
        </Button>
      </form>
    </Sheet>
  );
}

export function Settings() {
  const me = useMe().data!;
  const [sheet, setSheet] = useState<'password' | 'delete' | null>(null);
  const logout = useMutation({ mutationFn: () => api('POST', '/auth/logout'), onSuccess: signedOut });
  return (
    <Page
      title="Settings"
      action={
        <Link to="/" aria-label="Back to Home" className="order-first grid size-12 place-items-center rounded-full bg-surface">
          <ArrowLeft aria-hidden="true" />
        </Link>
      }
    >
      <Section title="You">
        <ul>
          <Row title={me.name} detail={me.email} />
          <Row title="Password">
            <RowButton label="Change" about="password" onClick={() => setSheet('password')} />
          </Row>
          {isApp && <Row title="Server" detail={getServer() ?? ''} />}
        </ul>
      </Section>
      <Devices />
      {me.role === 'admin' && <ServerPeople me={me} />}
      <Problem error={logout.error} />
      <div className="mt-2 flex flex-wrap gap-3">
        <Button look="quiet" busy={logout.isPending} onClick={() => logout.mutate()}>
          Sign out
        </Button>
        <Button look="danger" onClick={() => setSheet('delete')}>
          Delete account
        </Button>
      </div>
      {sheet === 'password' && <ChangePassword onClose={() => setSheet(null)} />}
      {sheet === 'delete' && <DeleteAccount onClose={() => setSheet(null)} />}
    </Page>
  );
}
