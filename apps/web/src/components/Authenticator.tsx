import { useMutation } from '@tanstack/react-query';
import qrcode from 'qrcode-generator';
import { useMemo, useState } from 'react';
import { api } from '../lib/api';
import { queries, useSignedIn } from '../lib/session';
import { CopyButton } from './RecoveryCode';
import { Button, Field, Problem, Sheet } from './ui';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => LETTERS[b % 32]).join('');

/** Always dark on white, whatever the theme: scanners need it. */
function Qr({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const size = qr.getModuleCount();
    let path = '';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
    return { size, path };
  }, [text]);
  return (
    <svg role="img" aria-label="QR code for your authenticator app" viewBox={`-4 -4 ${size + 8} ${size + 8}`} shapeRendering="crispEdges" className="mx-auto w-52 rounded-control">
      <rect x={-4} y={-4} width={size + 8} height={size + 8} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

export function Authenticator({ onClose }: { onClose: () => void }) {
  const me = useSignedIn();
  const [secret] = useState(newKey);
  const done = () => {
    void queries.invalidateQueries();
    onClose();
  };
  const save = useMutation({
    mutationFn: (v: Record<string, string>) =>
      me.authenticator ? api('POST', '/auth/authenticator/off', { password: v.password! }) : api('POST', '/auth/authenticator', { password: v.password!, code: v.code!, secret }),
    onSuccess: done,
  });
  const uri = `otpauth://totp/Kosh:${encodeURIComponent(me.email)}?secret=${secret}&issuer=Kosh`;
  return (
    <Sheet title={me.authenticator ? 'Turn off codes?' : 'Authenticator codes'} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
        }}
      >
        {me.authenticator ? (
          <p className="text-muted">Signing in will need only your password.</p>
        ) : (
          <>
            <p className="text-muted">Scan this with an app such as Google Authenticator or Aegis. Signing in will then ask for its code too.</p>
            <Qr text={uri} />
            <a href={uri} className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4">
              Open the app on this phone
            </a>
            <CopyButton text={secret} label="Copy the key" look="quiet" />
            <Field label="Code from the app" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
          </>
        )}
        <Field label="Your password" name="password" type="password" autoComplete="current-password" required />
        {!me.authenticator && <p className="text-sm text-muted">Lost that app? Your recovery code gets you back in, so keep it somewhere safe. Your other devices will be signed out.</p>}
        <Problem error={save.error} />
        <Button type="submit" look={me.authenticator ? 'danger' : 'main'} className="w-full" busy={save.isPending}>
          {me.authenticator ? 'Turn off' : 'Turn on'}
        </Button>
      </form>
    </Sheet>
  );
}
