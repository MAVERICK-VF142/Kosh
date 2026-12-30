import { formatPaise } from '@kosh/core';
import { hidden } from '../lib/ui-state';

/** Every amount on screen goes through here, so hiding them hides all of them. */
export function Money({ paise, sign = false, className = '' }: { paise: number; sign?: boolean; className?: string }) {
  const hide = hidden.use();
  if (hide) return <span className={`amount ${className}`} aria-label="Amount hidden">₹••••</span>;
  return <span className={`amount ${className}`}>{sign && paise > 0 ? '+' : ''}{formatPaise(paise)}</span>;
}
