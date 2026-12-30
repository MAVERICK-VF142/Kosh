import type { RecoveryCode as Code, SignedIn } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Note, type NoteColour } from '../components/Note';
import { RecoveryCode } from '../components/RecoveryCode';
import { Button, Field, Problem } from '../components/ui';
import { inbox, unread } from '../lib/inbox';
import { cleanServer, readLink } from '../lib/address';
import { api, ApiFailure, asksServer, deviceName, getServer, isApp, setServer } from '../lib/api';
import { signedIn, signedOut } from '../lib/session';

const stack: [string, NoteColour][] = [
  ['kosh-a', 2000],
  ['kosh-b', 50],
  ['kosh-c', 200],
];

/** Notes coming out of a wallet, with the form as the wallet's front. */
const Wallet = ({ title, intro, children }: { title: string; intro: string; children: ReactNode }) => (
  <div className="mx-auto flex min-h-dvh max-w-md flex-col overflow-x-clip pt-[calc(1rem+var(--top))] sm:justify-center sm:py-10">
    <div className="px-7 pt-8" aria-hidden="true">
      {stack.map(([seed, colour], i) => (
        <div key={seed} className="note-in -mb-28 origin-bottom-left" style={{ animationDelay: `${i * 80}ms`, rotate: `${(i - 2) * 5}deg` }}>
          <Note seed={seed} colour={colour} className="aspect-[9/5]" />
        </div>
      ))}
    </div>
    <main className="relative flex-1 rounded-t-sheet bg-surface px-6 pt-8 pb-[calc(2rem+var(--bottom))] sm:flex-none sm:rounded-sheet sm:px-8">
      <h1>{title}</h1>
      <p className="mt-2 mb-7 text-muted">{intro}</p>
      {children}
    </main>
  </div>
);

const values = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};

/** Only in an app built without a server of its own. */
const ServerField = () =>
  asksServer && <Field label="Server address" name="server" defaultValue={getServer() ?? ''} inputMode="url" autoCapitalize="none" required />;
async function chooseServer(typed = '') {
  if (!asksServer) return;
  // Only the test build made by CI may use a server without https, and only on the same machine.
  const server = import.meta.env.VITE_TRIAL && typed === 'http://localhost:4100' ? typed : cleanServer(typed);
  if (!server) throw new Error('Enter the server address, like kosh.example.com');
  await setServer(server);
}

const linkStyle = 'inline-flex min-h-12 items-center font-semibold underline underline-offset-4';

/** Something was shared before signing in. */
function SharedWaiting() {
  const waiting = inbox.use().length;
  const odd = unread.use();
  return (
    <p role="status" className="rounded-control border border-action p-4 font-semibold empty:hidden">
      {waiting ? 'Your shared payment is waiting. Sign in to check it.' : odd?.say}
    </p>
  );
}

export function SignIn() {
  const go = useNavigate();
  const [asking, setAsking] = useState(false);
  const login = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      await chooseServer(v.server);
      await signedIn(await api<SignedIn>('POST', '/auth/login', { email: v.email!, password: v.password!, deviceName: deviceName(), ...(v.code && { code: v.code }) }));
    },
    onSuccess: () => go({ to: '/' }),
  });
  const failed = login.error instanceof ApiFailure ? login.error.code : '';
  if (failed === 'code_needed' && !asking) setAsking(true);
  return (
    <Wallet title="Sign in to Kosh" intro="Your accounts, cards, cash and money you've lent, in one place.">
      <form onSubmit={(e) => login.mutate(values(e))} className="space-y-5">
        <SharedWaiting />
        <ServerField />
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        {asking && <Field label="Code from your authenticator app" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus required />}
        <Problem error={login.error} />
        <Button type="submit" busy={login.isPending} className="w-full">
          Sign in
        </Button>
      </form>
      <div className="mt-3 flex flex-wrap justify-between gap-x-6">
        <Link to="/join" className={linkStyle}>
          I have an invite link
        </Link>
        <Link to="/recover" className={linkStyle}>
          Forgot password
        </Link>
      </div>
    </Wallet>
  );
}

/** Takes the code out of the address bar's #part. In the app, or without one, the link is pasted. */
function useCode(kind: 'join' | 'reset') {
  const [code, setCode] = useState(() => location.hash.slice(1));
  const go = useNavigate();
  const paste = useMutation({
    mutationFn: async (text: string) => {
      const link = readLink(text);
      if (!link) throw new Error("That isn't an invite or reset link. Copy the whole link and paste it again.");
      if (isApp) await setServer(link.server);
      else if (link.server !== location.origin) throw new Error('That link is for a different server. Open it in your browser instead.');
      if (link.kind !== kind) await go({ to: `/${link.kind}`, hash: link.code });
      setCode(link.code);
    },
  });
  const form = (
    <form onSubmit={(e) => paste.mutate(values(e).link ?? '')} className="space-y-5">
      <Field label="Link" name="link" hint="Ask the person who runs your Kosh server for one." autoCapitalize="none" autoComplete="off" required />
      <Problem error={paste.error} />
      <Button type="submit" busy={paste.isPending} className="w-full">
        Continue
      </Button>
      <Link to="/sign-in" className={linkStyle}>
        Back to sign in
      </Link>
    </form>
  );
  return { code, form };
}

const passwordHint = 'At least 10 characters. A few random words work well.';

export function Join() {
  const go = useNavigate();
  const { code, form } = useCode('join');
  const join = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      const body = { code, name: v.name!, email: v.email!, password: v.password!, deviceName: deviceName() };
      const result = await api<SignedIn & Code>('POST', '/auth/signup', body);
      await signedIn(result);
      return result.recoveryCode;
    },
  });
  if (join.data)
    return (
      <Wallet title="Your recovery code" intro="You're in. One thing to save first.">
        <RecoveryCode code={join.data} done="I've saved it" onDone={() => go({ to: '/', replace: true })} />
      </Wallet>
    );
  if (!code) return <Wallet title="Join with a link" intro="Paste the invite link you were sent.">{form}</Wallet>;
  return (
    <Wallet title="Create your account" intro="Other people who use this server can't see what you add. The person who runs it could.">
      <form onSubmit={(e) => join.mutate(values(e))} className="space-y-5">
        <Field label="Name" name="name" autoComplete="name" maxLength={80} required />
        <Field label="Email" name="email" type="email" autoComplete="username" hint="You'll sign in with this." required />
        <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={10} hint={passwordHint} required />
        <Problem error={join.error} />
        <Button type="submit" busy={join.isPending} className="w-full">
          Create account
        </Button>
      </form>
      <Link to="/sign-in" className={`${linkStyle} mt-3`}>
        I already have an account
      </Link>
    </Wallet>
  );
}

export function Recover() {
  const go = useNavigate();
  const recover = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      await chooseServer(v.server);
      const result = await api<Code>('POST', '/auth/recover', { email: v.email!, recoveryCode: v.recoveryCode!, password: v.password! });
      await signedOut();
      return result.recoveryCode;
    },
  });
  if (recover.data)
    return (
      <Wallet title="Your new recovery code" intro="Your password is changed. The old code no longer works.">
        <RecoveryCode code={recover.data} done="Go to sign in" onDone={() => go({ to: '/sign-in', replace: true })} />
      </Wallet>
    );
  return (
    <Wallet title="Get back in" intro="Use the recovery code you saved when you joined. No code? Ask the person who runs your server for a reset link.">
      <form onSubmit={(e) => recover.mutate(values(e))} className="space-y-5">
        <ServerField />
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field label="Recovery code" name="recoveryCode" autoCapitalize="characters" autoComplete="off" spellCheck={false} required />
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={10} hint={passwordHint} required />
        <Problem error={recover.error} />
        <Button type="submit" busy={recover.isPending} className="w-full">
          Save password
        </Button>
      </form>
      <div className="mt-3 flex flex-wrap justify-between gap-x-6">
        <Link to="/sign-in" className={linkStyle}>
          Back to sign in
        </Link>
        <Link to="/reset" className={linkStyle}>
          I have a reset link
        </Link>
      </div>
    </Wallet>
  );
}

export function Reset() {
  const go = useNavigate();
  const { code, form } = useCode('reset');
  const reset = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      await api('POST', '/auth/reset', { code, password: v.password! });
      await signedOut();
    },
    onSuccess: () => go({ to: '/sign-in', replace: true }),
  });
  if (!code) return <Wallet title="Reset your password" intro="Paste the reset link you were sent.">{form}</Wallet>;
  return (
    <Wallet title="Choose a new password" intro="You'll be signed out everywhere, then you can sign in with the new one.">
      <form onSubmit={(e) => reset.mutate(values(e))} className="space-y-5">
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={10} hint={passwordHint} required />
        <Problem error={reset.error} />
        <Button type="submit" busy={reset.isPending} className="w-full">
          Save password
        </Button>
      </form>
    </Wallet>
  );
}
