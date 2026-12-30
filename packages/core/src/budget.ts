import { categoryOf, report, type Books } from './books';
import { monthRange } from './dates';

/** The same id on every device, so a category can't get two budgets. */
export function budgetId(category: string): string {
  let hash = 0xcbf29ce484222325n; // FNV-1a
  for (const byte of new TextEncoder().encode(category)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return `b0d9e700-0000-4000-8000-${BigInt.asUintN(48, hash ^ (hash >> 48n)).toString(16).padStart(12, '0')}`;
}

export interface BudgetNow {
  category: string;
  name: string;
  paise: number;
  /** After refunds. */
  spent: number;
}
/** Budgets for a month ("2026-12"), the fullest first. */
export function budgetsFor(books: Books, month: string): BudgetNow[] {
  const { from, to } = monthRange(month);
  const { byCategory } = report(books, from, to);
  return [...books.budgets.values()]
    .flatMap(({ category, paise }) => {
      const c = categoryOf(books, category);
      return c ? [{ category, name: c.name, paise, spent: Math.max(0, byCategory.get(category) ?? 0) }] : [];
    })
    .sort((a, b) => b.spent / b.paise - a.spent / a.paise);
}
