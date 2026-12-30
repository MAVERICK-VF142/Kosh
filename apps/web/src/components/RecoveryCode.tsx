import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Problem } from './ui';

/** Copies text and says so on the button itself. */
export function CopyButton({ text, label, look }: { text: string; label: string; look?: 'main' | 'quiet' }) {
  const [copied, setCopied] = useState(false);
  const copy = useMutation({
    mutationFn: () =>
      navigator.clipboard.writeText(text).catch(() => {
        throw new Error("Couldn't copy. Press and hold the text to copy it.");
      }),
    onSuccess: () => setCopied(true),
  });
  return (
    <>
      <Problem error={copy.error} />
      <Button look={look} className="w-full" onClick={() => copy.mutate()}>
        <span aria-live="polite">{copied ? 'Copied' : label}</span>
      </Button>
    </>
  );
}

export const RecoveryCode = ({ code, done, onDone }: { code: string; done: string; onDone: () => void }) => (
  <div className="space-y-4">
    <p className="text-muted">
      Write this down and keep it somewhere safe. If you forget your password, it's how you get back in without asking anyone. It's shown only once.
    </p>
    <p className="amount grid grid-cols-2 gap-x-4 gap-y-1 rounded-control border border-edge px-5 py-4 text-center text-2xl tracking-widest select-all">
      {code.split('-').map((part, i) => (
        <span key={i}>{part}</span>
      ))}
    </p>
    <CopyButton text={code} label="Copy code" look="quiet" />
    <Button className="w-full" onClick={onDone}>
      {done}
    </Button>
  </div>
);
