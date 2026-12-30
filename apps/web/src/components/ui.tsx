import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';

const looks = {
  main: 'bg-action text-on-action',
  quiet: 'border border-edge text-ink',
  danger: 'border border-alert text-alert',
};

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
      className={`inline-flex min-h-14 items-center justify-center gap-2 rounded-control px-6 font-semibold transition-[scale,opacity] duration-150 active:scale-[0.97] disabled:opacity-60 motion-reduce:transition-none ${looks[look]} ${className}`}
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

/** Always on the page, so screen readers hear the message when it appears. */
export const Problem = ({ error }: { error: Error | null }) => (
  <p role="alert" className="font-semibold text-alert empty:hidden">
    {error?.message}
  </p>
);

export function Sheet({ title, onClose, leaving = false, children }: { title: string; onClose: () => void; leaving?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    if (!dialog.querySelector('input')) document.getElementById(titleId)?.focus();
    return () => dialog.close();
  }, [titleId]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={`sheet ${leaving ? 'sheet-out' : ''} m-auto mb-0 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-sheet bg-surface p-0 text-ink sm:mb-auto sm:rounded-sheet`}
    >
      <div className="px-6 pt-4 pb-[calc(1.5rem+var(--bottom))]">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id={titleId} tabIndex={-1}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-3 grid size-12 place-items-center rounded-control">
            <X aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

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
