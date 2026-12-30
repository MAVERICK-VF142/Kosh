import { categoryOf, dayInMonth, insight, monthOf, monthRange, monthsSpent, report, runningSpent, shiftMonth, topPayees, type Books, type Insight } from '@kosh/core';
import { Link, Navigate, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { EntryList } from '../components/EntryList';
import { Money } from '../components/Money';
import { ButtonLink, SubPage } from '../components/ui';
import { useBooks } from '../lib/books';
import { useBack } from '../lib/nav';
import { hidden } from '../lib/ui-state';
import { monthName, plainDay, sorted, today } from '../lib/words';

const MONTHS = 6;
const shortMonth = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' });
const short = (month: string) => shortMonth.format(Date.parse(`${month}-01T00:00:00Z`));

/** The month being looked at is in the address, so Back returns to it. */
function useMonth(): string {
  const { month } = useSearch({ strict: false });
  const now = monthOf(today());
  return month && month < now ? month : now;
}

/** "₹400 more than", in words: a colour alone would say it's bad. */
const Change = ({ spent, before }: { spent: number; before: number }) =>
  spent === before ? <>The same as</> : <><Money paise={Math.abs(spent - before)} /> {spent > before ? 'more than' : 'less than'}</>;

function Headline({ books, month, now }: { books: Books; month: string; now: Insight }) {
  if (now.before === null) return month === monthOf(today()) ? <>Kosh can compare months from next month.</> : <>Kosh doesn't have enough of the month before to compare.</>;
  const mostly = now.mostly && categoryOf(books, now.mostly)?.name;
  return (
    <>
      <Change spent={now.spent} before={now.before} /> {month === monthOf(today()) ? 'this time last month' : 'the month before'}
      {mostly && now.spent !== now.before && <>, mostly on {mostly}</>}
    </>
  );
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="rounded-sheet bg-surface p-5">
    <h2 className="mb-4">{title}</h2>
    {children}
  </section>
);

/** One bar a month. Tapping one looks at that month. */
function Months({ books, month, category }: { books: Books; month: string; category?: string }) {
  const go = useNavigate();
  const now = monthOf(today());
  const list = monthsSpent(books, month > shiftMonth(now, -MONTHS) ? now : month, MONTHS, category);
  const most = Math.max(...list.map((m) => m.spent), 1);
  return (
    <div role="group" aria-label="Choose a month" className="grid grid-cols-6">
      {list.map((m) => {
        const on = m.month === month;
        return (
          <button
            key={m.month}
            type="button"
            aria-pressed={on}
            onClick={() => void go({ to: '.', search: { month: m.month }, replace: true, resetScroll: false, viewTransition: false })}
            className="group flex flex-col items-center justify-end"
          >
            <span aria-hidden="true" className="flex h-32 w-full items-end justify-center border-b border-edge">
              <span
                className={`w-7 origin-bottom rounded-t-sm transition-[height,background-color] duration-300 motion-reduce:transition-none ${on ? 'bg-chart' : 'bg-chart-past group-hover:bg-muted'}`}
                style={{ height: m.spent ? `${Math.max(2, (m.spent / most) * 100)}%` : 0 }}
              />
            </span>
            <span className={`grid min-h-11 place-items-center text-sm ${on ? 'font-bold' : 'text-muted'}`}>
              <span aria-hidden="true">{short(m.month)}</span>
              <span className="sr-only">
                {monthName(m.month)}, <Money paise={m.spent} /> spent
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A round number at or above the highest point, in paise. */
export function roundTop(paise: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(paise, 100)));
  return [1, 2, 4, 6, 8, 10].map((n) => n * step).find((n) => n >= paise) ?? paise;
}

/** Spending adding up through the month, over the same line for the month before. */
function Pace({ books, month, compare }: { books: Books; month: string; compare: boolean }) {
  const day = today();
  const last = shiftMonth(month, -1);
  const now = runningSpent(books, month, day);
  const before = compare ? runningSpent(books, last, day) : [];
  const [picked, pick] = useState<number | null>(null);
  const days = Math.max(Number(monthRange(month).to.slice(8)), before.length);
  const at = Math.min(picked ?? now.length, days);
  const top = roundTop(Math.max(...now, ...before));
  const x = (d: number) => ((d - 1) / (days - 1)) * 100;
  const y = (paise: number) => 100 - (Math.max(0, paise) / top) * 100;
  const path = (list: number[]) => list.map((p, i) => `${i ? 'L' : 'M'}${x(i + 1)} ${y(p)}`).join('');
  const series = [
    { name: monthName(month), list: now, stroke: 'stroke-chart', dot: 'bg-chart' },
    ...(before.length ? [{ name: monthName(last), list: before, stroke: 'stroke-chart-past', dot: 'bg-chart-past' }] : []),
  ];
  const [year, m] = month.split('-').map(Number) as [number, number];
  return (
    <>
      <p className="text-sm text-muted">By {at > Number(monthRange(month).to.slice(8)) ? `day ${at}` : plainDay(dayInMonth(year, m, at))}</p>
      <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
        {series.map((s) => (
          <div key={s.name}>
            <dt className="flex items-center gap-2 text-sm text-muted">
              <span aria-hidden="true" className={`h-1 w-4 rounded-full ${s.dot}`} />
              {s.name}
            </dt>
            <dd className="text-xl">{at <= s.list.length ? <Money paise={s.list[at - 1]!} /> : <span className="text-base text-muted">{s.list === now && month === monthOf(day) ? 'Not yet' : 'Month over'}</span>}</dd>
          </div>
        ))}
      </dl>
      <p aria-hidden="true" className="text-sm text-muted"><Money paise={top} /></p>
      <div className="relative h-40 border-y border-t-line border-b-edge">
        <span aria-hidden="true" className="absolute inset-x-0 top-1/2 border-t border-line" />
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          {[...series].reverse().map((s) => (
            <path key={s.name} d={path(s.list)} fill="none" strokeWidth={s.list === now ? 3 : 2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className={s.stroke} />
          ))}
        </svg>
        <span aria-hidden="true" className="absolute inset-y-0 border-l border-muted" style={{ left: `${x(at)}%` }} />
        {series.map((s) => at <= s.list.length && <span key={s.name} aria-hidden="true" className={`absolute size-3 -translate-1/2 rounded-full ring-2 ring-surface ${s.dot}`} style={{ left: `${x(at)}%`, top: `${y(s.list[at - 1]!)}%` }} />)}
        {/* The finger, mouse and arrow keys all move this, so nothing depends on hovering. */}
        <input
          type="range"
          aria-label="Day of the month"
          min={1}
          max={days}
          value={at}
          onChange={(e) => pick(Number(e.target.value))}
          className="absolute -inset-x-2 inset-y-0 h-full w-[calc(100%+1rem)] cursor-ew-resize touch-pan-y appearance-none rounded-control bg-transparent [&::-moz-range-thumb]:opacity-0 [&::-webkit-slider-runnable-track]:h-full [&::-webkit-slider-thumb]:h-full [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none"
        />
      </div>
      <div aria-hidden="true" className="mt-1 flex justify-between text-sm text-muted">
        <span>1</span>
        <span>{days}</span>
      </div>
      <p className="mt-2 text-sm text-muted">Slide along the lines to see any day.</p>
    </>
  );
}

function Categories({ books, month, now }: { books: Books; month: string; now: Insight }) {
  const most = now.categories[0]?.spent ?? 1;
  return (
    <ul className="-my-2 divide-y divide-line">
      {now.categories.map((c) => (
        <li key={c.category}>
          <Link to="/insights/$id" params={{ id: c.category }} search={{ month }} className="block py-3">
            <span className="flex justify-between gap-4">
              <span className="min-w-0 truncate font-semibold">{categoryOf(books, c.category)?.name}</span>
              <span className="flex shrink-0 items-center gap-1">
                <Money paise={c.spent} />
                <ChevronRight aria-hidden="true" className="-mr-1.5 size-5 text-muted" />
              </span>
            </span>
            <span aria-hidden="true" className="mt-1.5 block h-2">
              <span className="block h-full rounded-r-sm bg-chart" style={{ width: `${Math.max(1, (c.spent / most) * 100)}%` }} />
            </span>
            {c.before !== null && (
              <span className="mt-1 block text-sm text-muted">
                {c.before ? <><Change spent={c.spent} before={c.before} /> last time</> : 'Nothing last time'}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

const Hidden = () => <p className="rounded-sheet bg-surface p-5 text-muted">Amounts are hidden, so the charts are too. Tap the eye on Home to show them.</p>;

export function InsightsPage() {
  const books = useBooks();
  const month = useMonth();
  const hide = hidden.use();
  const now = insight(books, month, today());
  const payees = topPayees(books, month, 5);
  const back = useBack('/activity');
  const current = month === monthOf(today());
  const any = monthsSpent(books, monthOf(today()), 12).some((m) => m.spent > 0);
  return (
    <SubPage title="Insights" onBack={back}>
      {!any ? (
        <div className="space-y-5">
          <p className="text-muted">Charts show up here once Kosh knows what you've spent. Add payments as you go, or bring in a statement from an account's page to fill in past months.</p>
          <ButtonLink to="/add">Add a payment</ButtonLink>
        </div>
      ) : (
        <div className="space-y-4">
          <div aria-live="polite" className="mb-6">
            <p className="text-muted">Spent in {monthName(month)}</p>
            <p className="text-5xl"><Money paise={now.spent} /></p>
            <p className="mt-2"><Headline books={books} month={month} now={now} /></p>
          </div>
          {hide ? <Hidden /> : (
            <>
              <Card title="Month by month"><Months books={books} month={month} /></Card>
              {now.categories.length > 0 && (
                <>
                  <Card title="Where it went"><Categories books={books} month={month} now={now} /></Card>
                  <Card title={current ? 'Your pace this month' : 'How it added up'}><Pace key={month} books={books} month={month} compare={now.before !== null} /></Card>
                </>
              )}
            </>
          )}
          {payees.length > 0 && (
            <Card title="Who got the most">
              <ol className="-my-2 divide-y divide-line">
                {payees.map((p) => (
                  <li key={p.name} className="flex min-h-14 items-center justify-between gap-4">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.name}</span>
                      <span className="block text-sm text-muted">{p.times === 1 ? '1 payment' : `${p.times} payments`}</span>
                    </span>
                    <Money paise={p.spent} className="shrink-0" />
                  </li>
                ))}
              </ol>
            </Card>
          )}
          <p className="text-sm text-muted">Refunds are taken off. Moving money between your own accounts, and lending it, isn't spending.</p>
        </div>
      )}
    </SubPage>
  );
}

/** One category: its months, and what was paid. */
export function CategoryInsightPage() {
  const books = useBooks();
  const id = useParams({ strict: false }).id!;
  const month = useMonth();
  const hide = hidden.use();
  const back = useBack('/insights');
  const category = categoryOf(books, id);
  if (!category) return <Navigate to="/insights" replace />;
  const { from, to } = monthRange(month);
  const entries = sorted(books).filter(([, g]) => g.on >= from && g.on <= to && g.lines.some((l) => l.category === id));
  return (
    <SubPage title={category.name} onBack={back}>
      <p className="text-muted">{monthName(month)}</p>
      <p className="mb-6 text-5xl"><Money paise={report(books, from, to).byCategory.get(id) ?? 0} /></p>
      <div className="mb-8">{hide ? <Hidden /> : <Card title="Month by month"><Months books={books} month={month} category={id} /></Card>}</div>
      {entries.length ? <EntryList entries={entries} books={books} /> : <p className="text-muted">Nothing in this month.</p>}
    </SubPage>
  );
}

/** On Home, once there is a month to compare with. */
export function InsightLine({ books }: { books: Books }) {
  const month = monthOf(today());
  const now = insight(books, month, today());
  if (now.before === null) return null;
  return (
    <Link to="/insights" className="flex min-h-16 items-center justify-between gap-4 rounded-sheet bg-surface px-5 py-2">
      <span className="min-w-0">
        <span className="block font-semibold">Insights</span>
        <span className="block text-sm text-muted"><Headline books={books} month={month} now={now} /></span>
      </span>
      <ChevronRight aria-hidden="true" className="shrink-0" />
    </Link>
  );
}
