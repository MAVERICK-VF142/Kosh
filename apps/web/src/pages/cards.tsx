import { networkOf, newId, readCardNumber, readExpiry, spaced, weakPassword, type CardNetwork, type SavedCard } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { Link, Navigate, useParams } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { Choices } from '../components/controls';
import { Note, type NoteColour } from '../components/Note';
import { CopyButton } from '../components/RecoveryCode';
import { Button, ButtonLink, Field, Problem, SubPage } from '../components/ui';
import { commit, useBooks } from '../lib/books';
import { hideCard, lockCard, openCard, relock, showCard, type CardSecret } from '../lib/cards';
import { useBack } from '../lib/nav';
import { toast } from '../lib/ui-state';

const networks: Record<CardNetwork, string> = { visa: 'Visa', mastercard: 'Mastercard', rupay: 'RuPay', amex: 'American Express', diners: 'Diners Club', other: '' };
const colours: Record<CardNetwork, NoteColour> = { visa: 100, mastercard: 200, rupay: 50, amex: 500, diners: 10, other: 2000 };
const values = (e: FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
/** `undefined` when it's closed, or when another card is the open one. */
const useOpened = (card: SavedCard | undefined): CardSecret | undefined => {
  const open = openCard.use();
  return card && open?.card.locked === card.locked ? open.secret : undefined;
};

function Plastic({ card, secret }: { card: SavedCard; secret?: CardSecret }) {
  return (
    <Note seed={card.salt + card.digits} colour={colours[card.network]} className="aspect-[1.586] w-full">
      <div className="flex aspect-[1.586] flex-col justify-between p-5">
        <p className="flex justify-between gap-4 font-semibold">
          <span className="min-w-0 truncate">{card.name}</span>
          <span className="shrink-0">{card.type === 'debit' ? 'Debit' : 'Credit'}</span>
        </p>
        <div>
          <p className="amount note-clear -mx-2 w-fit rounded-lg px-2 text-[clamp(1.25rem,6.4vw,1.75rem)] whitespace-nowrap">
            {secret ? spaced(secret.number) : <><span aria-hidden="true">•••• •••• •••• </span><span className="sr-only">Ends in </span>{card.digits}</>}
          </p>
          <p className="mt-1 flex justify-between gap-4">
            <span className="note-clear -mx-2 min-w-0 truncate rounded-lg px-2 empty:hidden">{secret ? `${secret.holder} ${secret.expiry}`.trim() : ''}</span>
            <span className="note-clear -mx-2 ml-auto shrink-0 rounded-lg px-2 font-semibold empty:hidden">{networks[card.network]}</span>
          </p>
        </div>
      </div>
    </Note>
  );
}

export function CardsPage() {
  const { savedCards } = useBooks();
  return (
    <SubPage title="Saved cards" onBack={useBack('/accounts')}>
      {savedCards.size === 0 ? (
        <p className="mb-6 text-muted">Save your debit and credit cards here. They're locked on this device with a card password before they're saved, so the server can't read them.</p>
      ) : (
        <ul className="mb-6 space-y-4">
          {[...savedCards].map(([id, card]) => (
            <li key={id}>
              <Link to="/cards/$id" params={{ id }} className="block rounded-note">
                <Plastic card={card} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-3">
        <ButtonLink to="/cards/new">Add a card</ButtonLink>
        {savedCards.size > 0 && (
          <ButtonLink look="quiet" to="/cards/password">
            Change card password
          </ButtonLink>
        )}
      </div>
    </SubPage>
  );
}

export function CardPage() {
  const id = useParams({ strict: false }).id!;
  const live = useBooks().savedCards.get(id);
  const [first] = useState(live);
  const back = useBack('/cards');
  const [removing, setRemoving] = useState(false);
  const show = useMutation({ mutationFn: (password: string) => showCard(live!, password) });
  const remove = useMutation({
    mutationFn: async () => {
      await commit({ kind: 'savedCard', id, body: null });
      hideCard();
      toast.set({ text: 'Card removed' });
      back();
    },
  });
  const card = live ?? (remove.isIdle ? undefined : first);
  const secret = useOpened(card);
  if (!card) return <Navigate to="/cards" replace />;
  return (
    <SubPage title={card.name} onBack={back}>
      <Plastic card={card} secret={secret} />
      <div className="mt-6 space-y-5">
        {secret ? (
          <>
            {secret.cvv && (
              <p className="flex items-baseline justify-between gap-4">
                <span className="text-muted">CVV</span>
                <span className="amount text-2xl">{secret.cvv}</span>
              </p>
            )}
            <CopyButton text={secret.number} label="Copy card number" />
            <p className="text-sm text-muted">Hidden again after two minutes.</p>
            <div className="grid grid-cols-2 gap-3">
              <Button look="quiet" onClick={hideCard}>
                Hide
              </Button>
              <ButtonLink look="quiet" to="/cards/$id/edit" params={{ id }}>
                Edit
              </ButtonLink>
            </div>
          </>
        ) : (
          <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), show.mutate(values(e).password!))}>
            <Field label="Card password" name="password" type="password" autoComplete="off" maxLength={200} required />
            <Problem error={show.error} />
            <Button type="submit" className="w-full" busy={show.isPending}>
              Show card details
            </Button>
          </form>
        )}
        <Problem error={remove.error} />
        {removing ? (
          <div className="space-y-3">
            <p className="font-semibold">Remove this card? This can't be undone.</p>
            <div className="grid grid-cols-2 gap-3">
              <Button look="quiet" onClick={() => setRemoving(false)}>
                Keep it
              </Button>
              <Button look="danger" busy={remove.isPending} onClick={() => remove.mutate()}>
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <Button look="quiet" className="w-full" onClick={() => setRemoving(true)}>
            Remove card
          </Button>
        )}
      </div>
    </SubPage>
  );
}

const longEnough = (password: string, again: string) => {
  const weak = password.length < 10 ? 'Use at least 10 characters for the card password.' : weakPassword(password);
  if (weak) throw new Error(weak);
  if (password !== again) throw new Error("The two card passwords aren't the same.");
};
const forgotten = "Nobody can reset it. If you forget it, you'll have to add your cards again.";

function CardForm({ id, card, secret, onClose }: { id?: string; card?: SavedCard; secret?: CardSecret; onClose: () => void }) {
  const { savedCards } = useBooks();
  const [type, setType] = useState<SavedCard['type']>(card?.type ?? 'debit');
  const [isFirst] = useState(savedCards.size === 0);
  const save = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      const number = readCardNumber(v.number!);
      if (!number) throw new Error("That card number isn't right. Check each digit.");
      const expiry = readExpiry(v.expiry!);
      if (!expiry) throw new Error('Type the expiry like 09/29.');
      const cvv = v.cvv!.trim();
      if (cvv && !(networkOf(number) === 'amex' ? /^\d{4}$/ : /^\d{3}$/).test(cvv)) throw new Error('The CVV is the 3 digits on the back, or 4 on the front of American Express.');
      if (isFirst) longEnough(v.password!, v.again!);
      const others = card ? [card] : savedCards.values();
      const body = await lockCard(v.password!, others, { name: v.name!, type }, { number, expiry, holder: v.holder!.trim(), cvv });
      await commit({ kind: 'savedCard', id: id ?? newId(), body });
      hideCard();
      toast.set({ text: 'Card saved' });
      onClose();
    },
  });
  return (
    <SubPage title={card ? 'Edit card' : 'Add a card'} onBack={onClose}>
      <form className="space-y-5" autoComplete="off" onSubmit={(e) => (e.preventDefault(), save.mutate(values(e)))}>
        <Choices label="Type of card" value={type} onChange={setType} options={[['debit', 'Debit'], ['credit', 'Credit']]} />
        <Field label="Name for this card" name="name" defaultValue={card?.name} placeholder="HDFC Millennia" maxLength={80} autoComplete="off" required />
        <Field label="Card number" name="number" defaultValue={secret && spaced(secret.number)} inputMode="numeric" maxLength={24} autoComplete="off" required />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Expiry" name="expiry" defaultValue={secret?.expiry} inputMode="numeric" placeholder="MM/YY" maxLength={7} autoComplete="off" required />
          <Field label="CVV" name="cvv" defaultValue={secret?.cvv} inputMode="numeric" maxLength={4} autoComplete="off" />
        </div>
        <Field label="Name on the card" name="holder" defaultValue={secret?.holder} maxLength={60} autoComplete="off" autoCapitalize="characters" />
        <p className="text-sm text-muted">With the CVV, anyone who learns your card password can shop with this card. You can leave it out. Never save your PIN here.</p>
        <Field
          label={isFirst ? 'Make a card password' : 'Card password'}
          name="password"
          type="password"
          autoComplete="off"
          maxLength={200}
          hint={isFirst ? `One password for all your cards. Use a different one from your Kosh password. ${forgotten}` : undefined}
          required
        />
        {isFirst && <Field label="Card password again" name="again" type="password" autoComplete="off" maxLength={200} required />}
        <Problem error={save.error} />
        <Button type="submit" className="w-full" busy={save.isPending}>
          {save.isPending ? 'Locking' : 'Save card'}
        </Button>
      </form>
    </SubPage>
  );
}

export const NewCardPage = () => <CardForm onClose={useBack('/cards')} />;
export function EditCardPage() {
  const id = useParams({ strict: false }).id!;
  const card = useBooks().savedCards.get(id);
  const secret = useOpened(card);
  // Kept while editing, even when the two minutes run out.
  const [start] = useState(card && secret && { card, secret });
  const back = useBack('/cards/$id', { id });
  return start ? <CardForm id={id} {...start} onClose={back} /> : <Navigate to="/cards/$id" params={{ id }} replace />;
}

export function CardPasswordPage() {
  const { savedCards } = useBooks();
  const back = useBack('/cards');
  useEffect(hideCard, []);
  const save = useMutation({
    mutationFn: async (v: Record<string, string>) => {
      longEnough(v.password!, v.again!);
      const cards = await relock(savedCards, v.current!, v.password!);
      await commit(...cards.map(([id, body]) => ({ kind: 'savedCard' as const, id, body })));
      toast.set({ text: 'Card password changed' });
      back();
    },
  });
  if (!savedCards.size) return <Navigate to="/cards" replace />;
  return (
    <SubPage title="Change card password" onBack={back}>
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), save.mutate(values(e)))}>
        <Field label="Current card password" name="current" type="password" autoComplete="off" maxLength={200} required />
        <Field label="New card password" name="password" type="password" autoComplete="off" maxLength={200} hint={forgotten} required />
        <Field label="New card password again" name="again" type="password" autoComplete="off" maxLength={200} required />
        <Problem error={save.error} />
        <Button type="submit" className="w-full" busy={save.isPending}>
          Change card password
        </Button>
      </form>
    </SubPage>
  );
}
