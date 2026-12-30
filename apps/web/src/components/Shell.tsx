import { Link, Outlet } from '@tanstack/react-router';
import { House, Landmark, ReceiptIndianRupee, UsersRound } from 'lucide-react';

const tabs = [
  { to: '/', label: 'Home', Icon: House },
  { to: '/activity', label: 'Activity', Icon: ReceiptIndianRupee },
  { to: '/people', label: 'People', Icon: UsersRound },
  { to: '/accounts', label: 'Accounts', Icon: Landmark },
] as const;

export function Shell() {
  return (
    <div className="lg:pl-56">
      <main className="mx-auto max-w-xl px-5 pt-[calc(1rem+var(--top))] pb-[calc(6.5rem+var(--bottom))] lg:pt-10 lg:pb-10">
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 border-t border-line bg-surface pb-[var(--bottom)] lg:right-auto lg:top-0 lg:w-56 lg:border-t-0 lg:border-r lg:px-3 lg:pt-10"
      >
        <ul className="mx-auto flex max-w-xl lg:flex-col lg:gap-1">
          {tabs.map(({ to, label, Icon }) => (
            <li key={to} className="flex-1">
              <Link
                to={to}
                activeOptions={{ exact: true }}
                className="group flex min-h-16 flex-col items-center justify-center gap-0.5 text-sm text-muted aria-[current=page]:font-semibold aria-[current=page]:text-ink lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-control lg:px-3 lg:text-base"
              >
                <span className="rounded-full px-4 py-0.5 group-aria-[current=page]:bg-action group-aria-[current=page]:text-on-action">
                  <Icon aria-hidden="true" size={22} />
                </span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
