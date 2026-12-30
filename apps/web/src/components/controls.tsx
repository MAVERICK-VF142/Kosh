import type { Account, AccountKind } from '@kosh/core';
import { useId, useMemo, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { useBooks } from '../lib/books';
import { kindNames } from '../lib/words';

const box = 'min-h-14 w-full rounded-control border border-edge bg-ground px-4 text-ink';

export function Select({ label, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <select {...rest} id={id} className={box}>
        {children}
      </select>
    </div>
  );
}

export function AmountField({ label, big = false, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; big?: boolean }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={big ? 'sr-only' : 'mb-1.5 block font-semibold'}>
        {label}
      </label>
      <div className={big ? 'flex items-baseline gap-1 border-b-2 border-edge focus-within:border-action' : `flex items-center gap-1 ${box} focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink`}>
        <span aria-hidden="true" className={big ? 'amount text-4xl text-muted' : 'text-muted'}>
          ₹
        </span>
        <input {...rest} id={id} inputMode="decimal" autoComplete="off" placeholder="0" className={`amount w-full min-w-0 bg-transparent outline-none placeholder:text-muted ${big ? 'py-1 text-5xl' : 'min-h-12'}`} />
      </div>
    </div>
  );
}

/** Radio buttons that look like a switch or a row of chips. */
export function Choices<T extends string>({ label, value, options, onChange, look = 'switch' }: { label: string; value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (v: T) => void; look?: 'switch' | 'chips' }) {
  const name = useId();
  const each =
    look === 'switch'
      ? 'flex-1 justify-center rounded-control px-2 text-muted has-checked:bg-action has-checked:text-on-action'
      : 'rounded-full border border-edge px-4 has-checked:border-action has-checked:bg-action has-checked:text-on-action';
  return (
    <fieldset>
      <legend className={look === 'switch' ? 'sr-only' : 'mb-2 font-semibold'}>{label}</legend>
      <div className={look === 'switch' ? 'flex gap-1 rounded-[20px] bg-surface p-1' : 'flex flex-wrap gap-2'}>
        {options.map(([key, text]) => (
          <label key={key} className={`flex min-h-12 cursor-pointer items-center font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${each}`}>
            <input type="radio" name={name} className="sr-only" checked={value === key} onChange={() => onChange(key)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const groups: [string, AccountKind[]][] = [
  ['Yours', ['bank', 'card', 'cash', 'wallet']],
  ['People', ['person']],
  ['Loans and investments', ['loan', 'asset']],
];
export function AccountSelect({ label, value, onChange, only, not }: { label: string; value: string; onChange: (id: string) => void; only?: AccountKind[]; not?: string }) {
  const { accounts } = useBooks();
  const lists = useMemo(
    () =>
      groups
        .map(([title, kinds]) => [title, [...accounts].filter(([id, a]) => kinds.includes(a.kind) && (!only || only.includes(a.kind)) && id !== not && (!a.archived || id === value))] as const)
        .filter(([, list]) => list.length),
    [accounts, only, not, value],
  );
  const text = (a: Account) => `${a.name}${a.digits ? ` ${a.digits}` : ''}${a.kind === 'card' ? `, ${kindNames.card.toLowerCase()}` : ''}`;
  return (
    <Select label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled>
        Choose
      </option>
      {lists.map(([title, list]) => (
        <optgroup key={title} label={title}>
          {list.map(([id, a]) => (
            <option key={id} value={id}>
              {text(a)}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
