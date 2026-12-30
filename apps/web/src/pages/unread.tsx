import { useEffect, useState } from 'react';
import { CopyButton } from '../components/RecoveryCode';
import { ButtonLink, SubPage } from '../components/ui';
import { unread } from '../lib/inbox';
import { useBack } from '../lib/nav';

/** Something was shared, and it isn't a payment Kosh can save. It says why instead of doing nothing. */
export function UnreadPage() {
  const now = unread.use();
  const [seen, setSeen] = useState(now);
  if (now && now !== seen) setSeen(now); // another share while this page is open
  useEffect(() => () => unread.set(null), []);
  const back = useBack('/');
  const close = () => (unread.set(null), back());
  return (
    <SubPage title="Nothing to save" onBack={close}>
      <div className="space-y-5">
        <p role="status">{seen?.say ?? 'Share a payment with Kosh to see it here.'}</p>
        {seen && !seen.text && seen.about && <p className="text-muted">What arrived: {seen.about}. A screenshot of the receipt may work better.</p>}
        {seen?.text && (
          <section className="space-y-3">
            <h2 className="text-base">What Kosh read</h2>
            <p className="max-h-72 overflow-auto rounded-control bg-surface p-4 text-sm wrap-anywhere whitespace-pre-wrap">{seen.text}</p>
            <CopyButton text={seen.text} label="Copy this text" />
            <p className="text-sm text-muted">Kosh doesn't keep it. If this was a payment, send the text to whoever runs your Kosh, with names and numbers changed, so it can learn it.</p>
          </section>
        )}
        <ButtonLink className="w-full" to="/add" replace onClick={() => unread.set(null)}>
          Add by hand
        </ButtonLink>
      </div>
    </SubPage>
  );
}
