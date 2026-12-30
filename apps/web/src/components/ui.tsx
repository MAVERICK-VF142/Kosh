import { createLink } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useId, useRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';

const looks = {
  main: 'bg-action text-on-action',
  quiet: 'border border-edge text-ink',
  danger: 'border border-alert text-alert',
};

const shape = 'inline-flex min-h-14 items-center justify-center gap-2 rounded-control px-6 text-center font-semibold transition-[scale,opacity] duration-150 active:scale-[0.97] disabled:opacity-60 motion-reduce:transition-none';
type Anchor = AnchorHTMLAttributes<HTMLAnchorElement> & { ref?: Ref<HTMLAnchorElement> };

/** Looks like a button, opens a page. */
export const ButtonLink = createLink(({ look = 'main', className = '', ...rest }: Anchor & { look?: keyof typeof looks }) => <a {...rest} className={`${shape} ${looks[look]} ${className}`} />);

export function Button({
  look = 'main',
  busy = false,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof looks; busy?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      aria-busy={busy}
      disabled={busy || rest.disabled}
      className={`${shape} ${looks[look]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <input
        {...rest}
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="min-h-14 w-full rounded-control border border-edge bg-ground px-4 text-ink"
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Always on the page, so screen readers hear the message when it appears. It also comes into view. */
export function Problem({ error }: { error: Error | null }) {
  const place = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) place.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);
  return (
    <p ref={place} role="alert" className="scroll-my-28 font-semibold text-alert empty:hidden">
      {error?.message}
    </p>
  );
}

/** A page for one thing to do. The arrow leads back to where it was opened. */
export function SubPage({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!document.activeElement?.matches('main input')) heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <header className="mb-6 flex min-h-12 items-center gap-1">
        <button type="button" onClick={onBack} aria-label="Back" className="-ml-3 grid size-12 shrink-0 place-items-center rounded-control">
          <ArrowLeft aria-hidden="true" />
        </button>
        <h1 ref={heading} tabIndex={-1} className="min-w-0 wrap-anywhere">{title}</h1>
      </header>
      {children}
    </>
  );
}

/** Keeps the main button in reach on a long page. */
export const Bottom = ({ children }: { children: ReactNode }) => <div className="sticky bottom-0 -mx-5 bg-ground px-5 pt-2 pb-[calc(0.75rem+var(--bottom))]">{children}</div>;

export const Page = ({ title, back, action, children }: { title: string; back?: ReactNode; action?: ReactNode; children: ReactNode }) => (
  <>
    <header className="mb-6 flex min-h-12 items-center gap-4">
      {back}
      <h1 className="mr-auto min-w-0 wrap-anywhere">{title}</h1>
      {action}
    </header>
    {children}
  </>
);

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-8">
    <h2 className="mb-2">{title}</h2>
    <div className="rounded-sheet bg-surface px-5 py-2">{children}</div>
  </section>
);

export const Row = ({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) => (
  <li className="flex min-h-16 items-center justify-between gap-4 border-line py-2 not-last:border-b">
    <div className="min-w-0">
      <p className="truncate font-semibold">{title}</p>
      {detail && <p className="truncate text-sm text-muted">{detail}</p>}
    </div>
    {children}
  </li>
);

export const RowButton = ({ label, about, ...rest }: { label: string; about: string; onClick: () => void; disabled?: boolean }) => (
  <button type="button" {...rest} aria-label={`${label}: ${about}`} className="min-h-12 shrink-0 px-2 font-semibold underline underline-offset-4 disabled:opacity-60">
    {label}
  </button>
);

export const RowLink = createLink(({ label, about, ...rest }: Anchor & { label: string; about: string }) => (
  <a {...rest} aria-label={`${label}: ${about}`} className="inline-flex min-h-12 shrink-0 items-center px-2 font-semibold underline underline-offset-4">
    {label}
  </a>
));
