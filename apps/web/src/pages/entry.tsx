import type { SignedIn } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Note, type NoteColour } from '../components/Note';
import { Button, Field, Problem } from '../components/ui';
import { cleanServer, readLink } from '../lib/address';
import { api, deviceName, getServer, isApp, setServer } from '../lib/api';
import { signedIn, signedOut } from '../lib/session';

const stack: [string, NoteColour][] = [
  ['kosh-a', 100],
  ['kosh-b', 50],
  ['kosh-c', 200],
];

/** Notes coming out of a wallet, with the form as the wallet's front. */
const Wallet = ({ title, intro, children }: { title: string; intro: string; children: ReactNode }) => (
  <div className="mx-auto flex min-h-dvh max-w-md flex-col pt-[calc(2rem+var(--top))] sm:justify-center sm:py-10">
    <div className="px-5" aria-hidden="true">
      {stack.map(([seed, colour], i) => (
        <div key={seed} className="note-in -mb-28" style={{ animationDelay: `${i * 70}ms`, paddingInline: `${(2 - i) * 12}px` }}>
          <Note seed={seed} colour={colour} className="h-44" />
        </div>
      ))}
    </div>
    <main className="relative flex-1 rounded-t-sheet bg-surface px-5 pt-7 pb-[calc(2rem+var(--bottom))] sm:flex-none sm:rounded-sheet sm:px-8">
      <h1>{title}</h1>
      <p className="mt-1 mb-6 text-muted">{intro}</p>
      {children}
    </main>
  </div>
);

const values = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};

const linkStyle = 'inline-flex min-h-12 items-center font-semibold underline underline-offset-4';

export function SignIn() {
  const go = useNavigate();
  const login = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      if (isApp) {
        const server = cleanServer(v.server ?? '');
        if (!server) throw new Error('Enter the server address, like kosh.example.com');
        await setServer(server);
      }
      await signedIn(await api<SignedIn>('POST', '/auth/login', { email: v.email!, password: v.password!, deviceName: deviceName() }));
    },
    onSuccess: () => go({ to: '/' }),
  });
  return (
    <Wallet title="Sign in to Kosh" intro="Your accounts, cards, cash and money you've lent, in one place.">
      <form onSubmit={(e) => login.mutate(values(e))} className="space-y-5">
        {isApp && <Field label="Server address" name="server" defaultValue={getServer() ?? ''} inputMode="url" autoCapitalize="none" required />}
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <Problem error={login.error} />
        <Button type="submit" busy={login.isPending} className="w-full">
          Sign in
        </Button>
      </form>
      <Link to="/join" className={`${linkStyle} mt-3`}>
        I have an invite link
      </Link>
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
    mutationFn: async (v: Record<string, string>) =>
      signedIn(await api<SignedIn>('POST', '/auth/signup', { code, name: v.name!, email: v.email!, password: v.password!, deviceName: deviceName() })),
    onSuccess: () => go({ to: '/', replace: true }),
  });
  if (!code) return <Wallet title="Join with a link" intro="Paste the invite link you were sent.">{form}</Wallet>;
  return (
    <Wallet title="Create your account" intro="Only you will see what you add here.">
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
