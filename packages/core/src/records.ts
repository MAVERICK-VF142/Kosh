import { z } from 'zod';
import { isDay } from './dates';

/**
 * What Kosh stores. Money moves FROM one account TO another, always as a positive number of whole
 * paise. A blank side is the outside world, so an entry can never be out of balance.
 */
const id = z.uuid();
const day = z.string().refine(isDay, 'Enter a real date');
const name = z.string().trim().min(1, 'Enter a name').max(80, 'Use a shorter name');
/** ₹100 crore: far above real use, so more is a typing mistake. */
export const MAX_PAISE = 1e11;
const paise = z.number().int('Money must be whole paise');
const amount = paise.min(1, 'Enter an amount above zero').max(MAX_PAISE, 'That amount is too large');
const signed = paise.min(-MAX_PAISE, 'That amount is too large').max(MAX_PAISE, 'That amount is too large');
const dayOfMonth = z.number().int().min(1).max(31);

export const accountKinds = ['bank', 'card', 'cash', 'wallet', 'person', 'loan', 'asset'] as const;
export type AccountKind = (typeof accountKinds)[number];

export const accountSchema = z.strictObject({
  name,
  kind: z.enum(accountKinds),
  /** Last digits on the card or passbook; helps match a shared payment. */
  digits: z.string().regex(/^\d{2,6}$/, 'Use the last 4 digits').nullable(),
  /** Which rupee note it looks like. */
  note: z.union([z.literal(10), z.literal(20), z.literal(50), z.literal(100), z.literal(200), z.literal(500), z.literal(2000)]),
  /** Balance at the START of `openingOn`. Money you owe is negative. */
  openingPaise: signed,
  openingOn: day,
  limitPaise: amount.nullable(),
  statementDay: dayOfMonth.nullable(),
  dueDay: dayOfMonth.nullable(),
  archived: z.boolean(),
});

export const categorySchema = z.strictObject({ name, kind: z.enum(['expense', 'income']), archived: z.boolean() });

export const lineSchema = z
  .strictObject({
    from: id.nullable(),
    to: id.nullable(),
    paise: amount,
    category: z.string().max(40).nullable(),
    /** Corrects a balance without counting as spending or income. */
    adjustment: z.boolean(),
  })
  .superRefine((l, ctx) => {
    const say = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (!l.from && !l.to) say('Choose an account');
    else if (l.from && l.from === l.to) say('Choose two different accounts');
    else if (l.from && l.to && (l.category || l.adjustment)) say("Moving money between accounts doesn't take a category");
    else if (!(l.from && l.to) && l.adjustment === (l.category !== null)) say('Choose a category');
  });

/** One real-world payment. Saved, synced, edited and deleted whole. */
export const groupSchema = z.strictObject({
  on: day,
  /** Exact time, when known. Only for sorting within a day and spotting duplicates. */
  at: z.number().int().positive().nullable(),
  payee: z.string().trim().max(120),
  note: z.string().trim().max(500),
  /** Pending isn't counted yet. Void failed and never will be. */
  status: z.enum(['pending', 'posted', 'void']),
  refs: z.array(z.string().trim().min(4).max(40)).max(6),
  refundOf: id.nullable(),
  lines: z.array(lineSchema).min(1, 'Enter an amount').max(30),
});

/** "The bank said this much at the END of that day." Everything up to it is settled. */
export const checkpointSchema = z.strictObject({ account: id, on: day, bankPaise: signed });

/** A payment that comes again. It never saves itself: the person confirms each one. */
export const repeatSchema = z.strictObject({
  every: z.enum(['week', 'month', 'year']),
  /** The day of the month it belongs on, so the 31st comes back after a short month. */
  day: dayOfMonth,
  nextOn: day,
  payee: z.string().trim().max(120),
  note: z.string().trim().max(500),
  /** What it was last time. */
  lines: z.array(lineSchema).min(1).max(30),
});

/** The most to spend on one category in a month. */
export const budgetSchema = z.strictObject({ category: z.string().min(1).max(40), paise: amount });

export const cardNetworks = ['visa', 'mastercard', 'rupay', 'amex', 'diners', 'other'] as const;
export type CardNetwork = (typeof cardNetworks)[number];
/**
 * Details of a real debit or credit card. The number, name and expiry are inside `locked`, sealed on
 * the person's device with a card password the server never gets. The rest is only enough to list it.
 */
export const savedCardSchema = z.strictObject({
  name,
  type: z.enum(['debit', 'credit']),
  network: z.enum(cardNetworks),
  digits: z.string().regex(/^\d{4}$/),
  salt: z.string().regex(/^[\w-]{22}$/),
  iv: z.string().regex(/^[\w-]{16}$/),
  locked: z.string().regex(/^[\w-]{40,800}$/),
});

export const bodies = { account: accountSchema, category: categorySchema, group: groupSchema, checkpoint: checkpointSchema, savedCard: savedCardSchema, repeat: repeatSchema, budget: budgetSchema };
export type Kind = keyof typeof bodies;
export type Account = z.infer<typeof accountSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Line = z.infer<typeof lineSchema>;
export type Group = z.infer<typeof groupSchema>;
export type Checkpoint = z.infer<typeof checkpointSchema>;
export type Budget = z.infer<typeof budgetSchema>;
export type Repeat = z.infer<typeof repeatSchema>;
export type SavedCard = z.infer<typeof savedCardSchema>;
export interface Bodies {
  account: Account;
  category: Category;
  group: Group;
  checkpoint: Checkpoint;
  savedCard: SavedCard;
  repeat: Repeat;
  budget: Budget;
}

/** The same on every device from the start, so two phones never each create "Food". */
export const builtInCategories: Readonly<Record<string, Category>> = Object.fromEntries(
  (
    [
      ['food', 'Food and drink', 'expense'], ['groceries', 'Groceries', 'expense'], ['travel', 'Travel', 'expense'], ['fuel', 'Fuel', 'expense'],
      ['shopping', 'Shopping', 'expense'], ['bills', 'Bills and recharge', 'expense'], ['rent', 'Rent and home', 'expense'], ['health', 'Health', 'expense'],
      ['education', 'Education', 'expense'], ['fun', 'Entertainment', 'expense'], ['subscriptions', 'Subscriptions', 'expense'], ['personal', 'Personal care', 'expense'],
      ['family', 'Family', 'expense'], ['gifts', 'Gifts and donations', 'expense'], ['insurance', 'Insurance', 'expense'], ['interest', 'Loan interest', 'expense'],
      ['fees', 'Bank fees', 'expense'], ['tax', 'Tax', 'expense'], ['written-off', 'Written off', 'expense'], ['other', 'Other', 'expense'],
      ['salary', 'Salary', 'income'], ['business', 'Business', 'income'], ['interest-earned', 'Interest earned', 'income'], ['cashback', 'Cashback', 'income'],
      ['gift-received', 'Gift received', 'income'], ['other-income', 'Other income', 'income'],
    ] as const
  ).map(([key, label, kind]) => [key, { name: label, kind, archived: false }]),
);
