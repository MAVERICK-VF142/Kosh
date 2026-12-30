import type { CodeLink, Family } from '@kosh/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Navigate, useNavigate, useParams } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { CopyButton } from '../components/RecoveryCode';
import { Button, ButtonLink, Field, Problem, Row, RowLink, Section, SubPage } from '../components/ui';
import { api } from '../lib/api';
import { lookAt, putAwayFamily, unsaved } from '../lib/books';
import { useBack } from '../lib/nav';
import { queries, useSignedIn } from '../lib/session';

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long' });
const useFamily = () => useQuery({ queryKey: ['family'], queryFn: () => api<Family>('GET', '/family') });

/** After starting or joining: straight to the shared book. */
function useEnter() {
  const go = useNavigate();
  return async () => {
    await queries.invalidateQueries({ queryKey: ['me'] });
    void queries.invalidateQueries({ queryKey: ['family'] });
    lookAt('family');
    await go({ to: '/', replace: true });
  };
}

export function FamilyPage() {
  const { family } = useSignedIn();
  return family ? <Members name={family.name} /> : <Start />;
}

function Start() {
  const enter = useEnter();
  const start = useMutation({ mutationFn: (name: string) => api('POST', '/family', { name }), onSuccess: enter });
  return (
    <SubPage title="Family" onBack={useBack('/settings')}>
      <p className="mb-6 text-muted">A family book is a second book that you share. Everyone in it sees and changes everything in it: joint accounts, home cash, rent, groceries. Your own book and saved cards stay private.</p>
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), start.mutate(String(new FormData(e.currentTarget).get('name'))))}>
        <Field label="Name of the family book" name="name" placeholder="Sharma family" maxLength={40} autoComplete="off" required />
        <Problem error={start.error} />
        <Button type="submit" className="w-full" busy={start.isPending}>
          Start a family book
        </Button>
      </form>
      <ButtonLink look="quiet" className="mt-3 w-full" to="/family/join">
        Join with a code
      </ButtonLink>
    </SubPage>
  );
}

function Members({ name }: { name: string }) {
  const me = useSignedIn();
  const { data, error, isPending } = useFamily();
  const owner = data?.members.find((m) => m.id === me.id)?.owner;
  return (
    <SubPage title={name} onBack={useBack('/settings')}>
      <p className="mb-6 text-muted">Everyone here sees and changes everything in this book. Nobody sees your own book.</p>
      <Section title="People">
        <Problem error={error} />
        {isPending && <p className="py-4 text-muted">Loading people</p>}
        <ul>
          {data?.members.map((m) => (
            <Row key={m.id} title={m.id === me.id ? `${m.name} (you)` : m.name} detail={m.owner ? 'Runs this family' : `Joined ${day.format(m.joinedAt)}`}>
              {owner && m.id !== me.id && <RowLink label="Remove" about={m.name} to="/family/members/$id" params={{ id: m.id }} />}
            </Row>
          ))}
        </ul>
      </Section>
      <div className="flex flex-wrap gap-3">
        {owner && <ButtonLink to="/family/invite">Invite someone</ButtonLink>}
        <ButtonLink look="danger" to="/family/leave">
          Leave
        </ButtonLink>
      </div>
    </SubPage>
  );
}

export function JoinFamilyPage() {
  const { family } = useSignedIn();
  const enter = useEnter();
  const back = useBack('/family');
  const join = useMutation({ mutationFn: (code: string) => api('POST', '/family/join', { code }), onSuccess: enter });
  if (family && join.isIdle) return <Navigate to="/family" replace />;
  return (
    <SubPage title="Join a family" onBack={back}>
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), join.mutate(String(new FormData(e.currentTarget).get('code'))))}>
        <p className="text-muted">Everyone in the family will see what you add to the family book. They won't see your own book.</p>
        <Field label="Code" name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} hint="From the person who runs the family book." required />
        <Problem error={join.error} />
        <Button type="submit" className="w-full" busy={join.isPending}>
          Join
        </Button>
      </form>
    </SubPage>
  );
}

export function InvitePage() {
  const { role } = useSignedIn();
  const make = useMutation({ mutationFn: () => api<CodeLink>('POST', '/family/invite') });
  return (
    <SubPage title="Invite to the family" onBack={useBack('/family')}>
      {make.data ? (
        <>
          <p className="mb-4 text-muted">Send this privately. In Kosh they open Settings, Family, Join with a code. It works once, until {day.format(make.data.expiresAt)}, and won't be shown again.</p>
          <p className="mb-5 rounded-control border border-line p-4 text-xl font-semibold break-all select-all">{make.data.code}</p>
          <CopyButton text={make.data.code} label="Copy code" />
        </>
      ) : (
        <div className="space-y-5">
          <p>Whoever joins sees everything in the family book, from the first day, and can change it.</p>
          <p className="text-muted">They need their own Kosh account on this server first. {role === 'admin' ? 'You can invite them to the server in Settings.' : 'The person who runs the server can invite them.'}</p>
          <Problem error={make.error} />
          <Button className="w-full" busy={make.isPending} onClick={() => make.mutate()}>
            Make a code
          </Button>
        </div>
      )}
    </SubPage>
  );
}

function Sure({ title, action, run, children }: { title: string; action: string; run: () => Promise<unknown>; children: ReactNode }) {
  const back = useBack('/family');
  const go = useMutation({ mutationFn: run });
  return (
    <SubPage title={title} onBack={back}>
      <div className="space-y-5">
        {children}
        <Problem error={go.error} />
        <Button look="danger" className="w-full" busy={go.isPending} onClick={() => go.mutate()}>
          {action}
        </Button>
      </div>
    </SubPage>
  );
}

export function RemoveMemberPage() {
  const id = useParams({ strict: false }).id!;
  const { data } = useFamily();
  const back = useBack('/family');
  const member = data?.members.find((m) => m.id === id);
  if (!member) return data ? <Navigate to="/family" replace /> : null;
  const run = async () => {
    await api('DELETE', `/family/members/${id}`);
    back();
    await queries.invalidateQueries({ queryKey: ['family'] });
  };
  return (
    <Sure title={`Remove ${member.name}?`} action="Remove" run={run}>
      <p>They can't open the family book any more. What they added stays.</p>
      <p className="text-muted">Codes you've made and nobody has used stop working too.</p>
    </Sure>
  );
}

export function LeavePage() {
  const go = useNavigate();
  const { data, error } = useFamily();
  const [losing, setLosing] = useState(0);
  const last = data?.members.length === 1;
  const run = async () => {
    const left = last ? 0 : await unsaved('family');
    setLosing(left);
    if (left && !losing) return;
    await api('POST', '/family/leave');
    await go({ to: '/', replace: true });
    await putAwayFamily();
  };
  if (!data) return <SubPage title="Leave the family?" onBack={() => void go({ to: '/family' })}><Problem error={error} /></SubPage>;
  return (
    <Sure title={last ? 'Delete the family book?' : 'Leave the family?'} action={last ? 'Leave and delete' : losing ? 'Leave anyway' : 'Leave'} run={run}>
      <p>{last ? "You're the only one in it, so the family book and everything in it is deleted. This can't be undone. You can export it in Settings first." : 'What you added stays with the others. To come back you need a new code.'}</p>
      <p role="alert" className="font-semibold empty:hidden">{losing > 0 && `${losing === 1 ? "1 change of yours isn't" : `${losing} changes of yours aren't`} saved on the server yet. Leaving now loses ${losing === 1 ? 'it' : 'them'}.`}</p>
    </Sure>
  );
}
