import { categoryOf, type Books, type Clash, type Group } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { settle, useBooks } from '../lib/books';
import { dayName, describe } from '../lib/words';
import { Money } from './Money';
import { Button, Problem, SubPage } from './ui';

function Side({ title, clash, body, books }: { title: string; clash: Clash; body: Clash['mine']; books: Books }) {
  const d = body && clash.kind === 'group' ? describe(body as Group, books) : null;
  return (
    <section className="rounded-control border border-edge p-4">
      <h3 className="text-sm font-semibold text-muted">{title}</h3>
      {!body && <p className="font-semibold">Deleted</p>}
      {d && (
        <>
          <p className="flex justify-between gap-4 text-lg font-semibold">
            {d.title} <Money paise={d.paise} />
          </p>
          <p className="text-muted">
            {d.detail}. {dayName((body as Group).on)}
          </p>
        </>
      )}
      {body && !d && <p className="font-semibold">{'name' in body ? body.name : 'every' in body ? `${body.payee || 'A repeating payment'}, next ${dayName(body.nextOn)}` : 'category' in body ? `Budget for ${categoryOf(books, body.category)?.name ?? 'a category'}` : 'A matched balance'}</p>}
    </section>
  );
}

/** Two versions of one thing. The person picks; Kosh never mixes them. */
export function ClashForm({ clash, onClose }: { clash: Clash; onClose: () => void }) {
  const books = useBooks();
  const pick = useMutation({ mutationFn: (keep: 'mine' | 'theirs' | 'both') => settle(clash, keep), onSuccess: onClose });
  const choose = (keep: 'mine' | 'theirs' | 'both', text: string) => (
    <Button look="quiet" className="w-full" busy={pick.isPending} onClick={() => pick.mutate(keep)}>
      {text}
    </Button>
  );
  return (
    <SubPage title={clash.message ? "This couldn't be saved" : 'Changed in two places'} onBack={onClose}>
      <div className="space-y-4">
        <p className="text-muted">{clash.message ?? 'You changed this here, and it was also changed on another device. Which one is right?'}</p>
        <Side title="From this device" clash={clash} body={clash.mine} books={books} />
        {(!clash.message || clash.theirs) && <Side title="Saved now" clash={clash} body={clash.theirs} books={books} />}
        <Problem error={pick.error} />
        {choose('mine', clash.message ? 'Try again' : "Use this device's")}
        {choose('theirs', clash.theirs ? 'Keep the saved one' : 'Leave it out')}
        {!clash.message && clash.kind === 'group' && clash.mine && clash.theirs && choose('both', 'Keep both')}
      </div>
    </SubPage>
  );
}
