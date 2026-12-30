import { Link, Outlet, useLocation } from '@tanstack/react-router';
import type { CSSProperties } from 'react';
import { House, Landmark, ReceiptIndianRupee, UsersRound } from 'lucide-react';

const tabs = [
  { to: '/', label: 'Home', Icon: House },
  { to: '/activity', label: 'Activity', Icon: ReceiptIndianRupee },
  { to: '/people', label: 'People', Icon: UsersRound },
  { to: '/accounts', label: 'Accounts', Icon: Landmark },
] as const;

export function Shell() {
  const path = useLocation({ select: (l) => l.pathname });
  const here = tabs.findIndex((t) => t.to === path);
  return (
    <div className="lg:pl-60">
      <main className="mx-auto max-w-xl px-5 pt-[calc(1rem+var(--top))] pb-[calc(8rem+var(--bottom))] lg:pt-12 lg:pb-12">
        <Outlet />
      </main>
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 bottom-0 h-[calc(6.5rem+var(--bottom))] bg-linear-to-t from-ground from-45% to-transparent lg:hidden" />
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[calc(0.75rem+var(--bottom))] mx-auto max-w-md rounded-sheet border border-line bg-surface p-1.5 lg:inset-x-auto lg:top-4 lg:bottom-4 lg:left-4 lg:w-52 lg:p-2"
      >
        <ul className="relative grid grid-cols-4 lg:grid-cols-1 lg:gap-1">
          {here >= 0 && (
            <li
              aria-hidden="true"
              className="tab-mark absolute inset-y-0 left-0 w-1/4 translate-x-[calc(var(--here)*100%)] rounded-[22px] bg-action lg:h-12 lg:w-full lg:translate-x-0 lg:translate-y-[calc(var(--here)*(100%+0.25rem))]"
              style={{ '--here': here } as CSSProperties}
            />
          )}
          {tabs.map(({ to, label, Icon }) => (
            <li key={to} className="relative">
              <Link
                to={to}
                activeOptions={{ exact: true }}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[22px] text-sm text-muted transition-[color,scale] duration-200 active:scale-95 aria-[current=page]:font-semibold aria-[current=page]:text-on-action motion-reduce:transition-none lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base"
              >
                <Icon aria-hidden="true" size={22} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
