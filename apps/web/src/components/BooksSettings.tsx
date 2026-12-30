import { categoryUsed, newId, toCsv, toJson, type Category } from '@kosh/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { isApp } from '../lib/api';
import { commit, useOpen } from '../lib/books';
import { lockOn, setLock } from '../lib/lock';
import { remindOn, setRemind } from '../lib/remind';
import { saveFile } from '../lib/save-file';
import { toast } from '../lib/ui-state';
import { today } from '../lib/words';
import { Choices } from './controls';
import { Button, Field, Problem, Row, RowButton, RowLink, Section, SubPage } from './ui';

export function CategoryForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const { books } = useOpen();
  const [old] = useState(id ? books.categories.get(id) : undefined);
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
    <SubPage title={old ? 'Edit category' : 'Add a category'} onBack={onClose}>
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
    </SubPage>
  );
}

export function BooksSettings() {
  const { books, ready } = useOpen();
  const lock = lockOn.use();
  const save = useMutation({
    mutationFn: (type: 'csv' | 'json') =>
      type === 'csv' ? saveFile(`kosh-${today()}.csv`, 'text/csv', toCsv(books)) : saveFile(`kosh-${today()}.json`, 'application/json', toJson(books, Date.now())),
  });
  const change = useMutation({ mutationFn: setLock });
  const reminding = remindOn.use();
  const changeReminders = useMutation({ mutationFn: setRemind });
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
      {isApp && (
        <Section title="Reminders">
          <Problem error={changeReminders.error} />
          <ul>
            <Row title={reminding ? 'On' : 'Off'} detail="Repeats and card bills, around 9 in the morning">
              <RowButton label={reminding ? 'Turn off' : 'Turn on'} about="reminders" disabled={changeReminders.isPending} onClick={() => changeReminders.mutate(!reminding)} />
            </Row>
          </ul>
        </Section>
      )}
      {isApp && (
        <Section title="Pictures you share">
          <p className="py-3 text-muted">Kosh reads them on this phone and never uploads them. The reader is made by Google and may send Google usage details, such as your phone's model, speed and errors, but not the picture or what's in it.</p>
        </Section>
      )}
      <Section title="Your categories">
        <ul>
          {[...books.categories].map(([id, c]) => (
            <Row key={id} title={c.name} detail={c.archived ? 'Archived' : c.kind === 'income' ? 'Income' : 'Spending'}>
              <RowLink label="Edit" about={c.name} to="/settings/categories/$id" params={{ id }} />
            </Row>
          ))}
          <Row title={books.categories.size ? 'Another one' : 'Add your own'}>
            <RowLink label="Add" about="category" to="/settings/categories/new" />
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
        <p className="py-3 text-sm text-muted">These files aren't locked, so anyone who has them can read them. Your saved cards are left out.</p>
      </Section>
    </>
  );
}
