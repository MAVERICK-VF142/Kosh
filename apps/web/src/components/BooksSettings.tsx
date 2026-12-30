import { categoryUsed, newId, toCsv, toJson, type Category } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { isApp } from '../lib/api';
import { commit, useOpen } from '../lib/books';
import { lockOn, setLock } from '../lib/lock';
import { saveFile } from '../lib/save-file';
import { toast } from '../lib/ui-state';
import { today } from '../lib/words';
import { Choices } from './controls';
import { Button, Field, Problem, Row, RowButton, Section, Sheet } from './ui';

function CategorySheet({ id, onClose }: { id?: string; onClose: () => void }) {
  const { books } = useOpen();
  const old = id ? books.categories.get(id) : undefined;
  const [kind, setKind] = useState<Category['kind']>(old?.kind ?? 'expense');
  const used = id ? categoryUsed(id, books) : false;
  const save = useMutation({
    mutationFn: async (body: Category | null) => {
      await commit({ kind: 'category', id: id ?? newId(), body });
      toast.set({ text: body ? 'Saved' : 'Deleted' });
      onClose();
    },
  });
  return (
    <Sheet title={old ? 'Edit category' : 'Add a category'} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          const name = String(new FormData(e.currentTarget).get('name'));
          save.mutate({ name, kind, archived: old?.archived ?? false });
        }}
      >
        <Field label="Name" name="name" defaultValue={old?.name} maxLength={80} autoComplete="off" required />
        {!used && <Choices label="Kind" value={kind} onChange={setKind} options={[['expense', 'Spending'], ['income', 'Income']]} />}
        <Problem error={save.error} />
        <Button type="submit" className="w-full" busy={save.isPending}>
          Save
        </Button>
        {old && (
          <Button look="quiet" className="w-full" busy={save.isPending} onClick={() => save.mutate(used ? { ...old, archived: !old.archived } : null)}>
            {!used ? 'Delete' : old.archived ? 'Use again' : 'Archive'}
          </Button>
        )}
      </form>
    </Sheet>
  );
}

export function BooksSettings() {
  const { books, ready } = useOpen();
  const lock = lockOn.use();
  const [sheet, setSheet] = useState<{ id?: string } | null>(null);
  const save = useMutation({
    mutationFn: (type: 'csv' | 'json') =>
      type === 'csv' ? saveFile(`kosh-${today()}.csv`, 'text/csv', toCsv(books)) : saveFile(`kosh-${today()}.json`, 'application/json', toJson(books, Date.now())),
  });
  const change = useMutation({ mutationFn: setLock });
  return (
    <>
      {isApp && (
        <Section title="App lock">
          <Problem error={change.error} />
          <ul>
            <Row title={lock ? 'On' : 'Off'} detail="Uses the fingerprint, face or PIN of this phone">
              <RowButton label={lock ? 'Turn off' : 'Turn on'} about="app lock" disabled={change.isPending} onClick={() => change.mutate(!lock)} />
            </Row>
          </ul>
        </Section>
      )}
      <Section title="Your categories">
        <ul>
          {[...books.categories].map(([id, c]) => (
            <Row key={id} title={c.name} detail={c.archived ? 'Archived' : c.kind === 'income' ? 'Income' : 'Spending'}>
              <RowButton label="Edit" about={c.name} onClick={() => setSheet({ id })} />
            </Row>
          ))}
          <Row title={books.categories.size ? 'Another one' : 'Add your own'}>
            <RowButton label="Add" about="category" disabled={!ready} onClick={() => setSheet({})} />
          </Row>
        </ul>
      </Section>
      <Section title="Take your data with you">
        <Problem error={save.error} />
        <ul>
          <Row title="For Excel or Sheets" detail="Every payment, as a CSV file">
            <RowButton label="Export" about="CSV" disabled={!ready || save.isPending} onClick={() => save.mutate('csv')} />
          </Row>
          <Row title="Full copy" detail="Everything in Kosh, as a JSON file">
            <RowButton label="Export" about="full copy" disabled={!ready || save.isPending} onClick={() => save.mutate('json')} />
          </Row>
        </ul>
        <p className="py-3 text-sm text-muted">These files aren't locked. Anyone who has them can read them.</p>
      </Section>
      {sheet && <CategorySheet {...sheet} onClose={() => setSheet(null)} />}
    </>
  );
}
