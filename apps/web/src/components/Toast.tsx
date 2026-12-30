import { useEffect } from 'react';
import { toast } from '../lib/ui-state';

export function Toast() {
  const message = toast.use();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => toast.set(null), 7000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-3 bottom-[calc(6.25rem+var(--bottom))] z-10 mx-auto max-w-md lg:bottom-6">
      {message && (
        <div className="toast-in pointer-events-auto flex min-h-14 items-center justify-between gap-4 rounded-control bg-ink py-1 pr-2 pl-5 font-semibold text-ground">
          {message.text}
          {message.undo && (
            <button
              type="button"
              className="min-h-12 shrink-0 px-3 underline underline-offset-4"
              onClick={() => {
                const { undo } = message;
                toast.set(null);
                undo!().catch((err: Error) => toast.set({ text: err.message }));
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
