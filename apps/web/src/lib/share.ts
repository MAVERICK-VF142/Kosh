import { familyCopy, shareChanges, type Change, type Group } from '@kosh/core';
import { undoing, useFamilyBook, useMine, which } from './books';
import { useSignedIn } from './session';

/** Payments made from the person's own accounts for the family. Null when there's no family book to put them in. */
export function useShare() {
  const { id, name, family } = useSignedIn();
  const mine = useMine().books;
  const { books, ready } = useFamilyBook();
  const own = which.use() === 'mine';
  if (!family || !ready || !own) return null;
  const copy = (g: Group) => familyCopy(g, id, mine, books);
  return {
    name: family.name,
    has: (payment: string) => books.groups.has(payment),
    can: (g: Group) => copy(g) !== null,
    /** Changes for the family's book. Without a payment, takes it out. */
    changes: (payment: string, g: Group | null): Change[] => shareChanges(payment, g && copy(g), { id, name }, books),
  };
}
/** The person stays in the family's book: something else may be under their name by then. */
export const unshare = (changes: Change[]) => undoing('family', changes.filter((c) => c.kind === 'group'));
