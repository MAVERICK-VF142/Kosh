import type { CodeLink, Device, Me, RecoveryCode as Code, ServerUser } from '@kosh/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CopyButton, RecoveryCode } from '../components/RecoveryCode';
import { Authenticator } from '../components/Authenticator';
import { BooksSettings } from '../components/BooksSettings';
import { Button, Field, Page, Problem, Row, RowButton, Section, Sheet } from '../components/ui';
import { api, getServer, isApp } from '../lib/api';
import { closeForGood, unsaved } from '../lib/books';
import { queries, useSignedIn } from '../lib/session';
import { setTheme, useTheme } from '../lib/theme';

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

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
  return (
    <Sheet title={link.path === 'join' ? 'Invite link' : `Reset link for ${link.who}`} onClose={onClose}>
      <p className="mb-4 text-muted">Send this privately. It works once, until {day.format(link.expiresAt)}, and won't be shown again.</p>
      <p className="mb-5 rounded-control border border-line p-4 break-all select-all">{url}</p>
      <CopyButton text={url} label="Copy link" />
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
      <p className="mb-3 text-sm text-muted">Kosh never shows people each other's money. But because you run this server, you could reach its data or reset a password, so only invite people who trust you. They're told when you reset theirs.</p>
      {link && <LinkSheet link={link} onClose={() => setLink(null)} />}
    </Section>
  );
}

const field = (e: FormEvent<HTMLFormElement>, name: string) => String(new FormData(e.currentTarget).get(name));

function ChangePassword({ onClose }: { onClose: () => void }) {
  const save = useMutation({
    mutationFn: (v: { current: string; password: string }) => api('POST', '/auth/password', v),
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
          save.mutate({ current: field(e, 'current'), password: field(e, 'password') });
        }}
      >
        <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={10} hint="At least 10 characters. Your other devices will be signed out." required />
        <Problem error={save.error} />
        <Button type="submit" className="w-full" busy={save.isPending}>
          Save password
        </Button>
      </form>
    </Sheet>
  );
}

function NewRecoveryCode({ onClose }: { onClose: () => void }) {
  const make = useMutation({ mutationFn: (password: string) => api<Code>('POST', '/auth/recovery-code', { password }) });
  return (
    <Sheet title="New recovery code" onClose={onClose}>
      {make.data ? (
        <RecoveryCode code={make.data.recoveryCode} done="I've saved it" onDone={onClose} />
      ) : (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            make.mutate(field(e, 'password'));
          }}
        >
          <p className="text-muted">It gets you back in if you forget your password. Your old code stops working.</p>
          <Field label="Password" name="password" type="password" autoComplete="current-password" required />
          <Problem error={make.error} />
          <Button type="submit" className="w-full" busy={make.isPending}>
            Make a new code
          </Button>
        </form>
      )}
    </Sheet>
  );
}

function Appearance() {
  const theme = useTheme();
  return (
    <Section title="Look">
      <fieldset className="grid grid-cols-2 gap-1 py-2">
        <legend className="sr-only">Look</legend>
        {(['dark', 'light'] as const).map((t) => (
          <label
            key={t}
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-control font-semibold text-muted has-checked:bg-action has-checked:text-on-action has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            <input type="radio" name="theme" className="sr-only" checked={theme === t} onChange={() => setTheme(t)} />
            {t === 'dark' ? 'UV light' : 'Daylight'}
          </label>
        ))}
      </fieldset>
    </Section>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const remove = useMutation({
    mutationFn: (password: string) => api('POST', '/auth/delete-account', { password }),
    onSuccess: closeForGood,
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
  const me = useSignedIn();
  const [sheet, setSheet] = useState<'password' | 'recovery' | 'codes' | 'delete' | null>(null);
  const [losing, setLosing] = useState(0);
  const logout = useMutation({
    mutationFn: async (anyway: boolean) => {
      const left = await unsaved();
      setLosing(left);
      if (left && !anyway) return;
      await api('POST', '/auth/logout');
      await closeForGood();
    },
  });
  return (
    <Page
      title="Settings"
      back={
        <Link to="/" aria-label="Back to Home" className="grid size-12 shrink-0 place-items-center rounded-full bg-surface">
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
          <Row title="Authenticator codes" detail={me.authenticator ? 'On' : 'Off'}>
            <RowButton label={me.authenticator ? 'Turn off' : 'Turn on'} about="authenticator codes" onClick={() => setSheet('codes')} />
          </Row>
          <Row title="Recovery code">
            <RowButton label="Replace" about="recovery code" onClick={() => setSheet('recovery')} />
          </Row>
          {isApp && <Row title="Server" detail={getServer() ?? ''} />}
        </ul>
      </Section>
      <BooksSettings />
      <Appearance />
      <Devices />
      {me.role === 'admin' && <ServerPeople me={me} />}
      <Problem error={logout.error} />
      <p role="alert" className="font-semibold empty:hidden">
        {losing > 0 && `${losing === 1 ? "1 change isn't" : `${losing} changes aren't`} saved on the server yet. Signing out now deletes ${losing === 1 ? 'it' : 'them'}.`}
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        <Button look="quiet" busy={logout.isPending} onClick={() => logout.mutate(losing > 0)}>
          {losing ? 'Sign out anyway' : 'Sign out'}
        </Button>
        <Button look="danger" onClick={() => setSheet('delete')}>
          Delete account
        </Button>
      </div>
      {sheet === 'password' && <ChangePassword onClose={() => setSheet(null)} />}
      {sheet === 'codes' && <Authenticator onClose={() => setSheet(null)} />}
      {sheet === 'recovery' && <NewRecoveryCode onClose={() => setSheet(null)} />}
      {sheet === 'delete' && <DeleteAccount onClose={() => setSheet(null)} />}
    </Page>
  );
}
