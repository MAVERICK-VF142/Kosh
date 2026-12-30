# Database

> **Changed on 30 December 2026.** The money rules below still hold, but accounts, categories, payments and checkpoints are now stored as whole, versioned records in one `records` table, not a table each. Their shape and rules live in `packages/core/src/records.ts` and `books.ts`, used by the app and the server alike. `revisions` keeps every version, and `ops` makes a change sent twice count once. Balances are never stored.

SQLite in WAL mode, foreign keys on.

## Rules

1. **Money is whole paise.** ₹249.50 is stored as `24950`. No decimals anywhere.
2. **Amounts are always positive.** Direction comes from the `from` and `to` accounts.
3. **Balances are calculated, never stored:** opening balance + everything in − everything out.
4. Times are stored in UTC. Days and months follow Indian time (IST).
5. IDs are UUIDv7, created by the device making the entry.
6. Entries are soft-deleted, so undo and sync work.
7. Every table below except `users` and `invites` has `user_id`. Links between tables use `(user_id, id)`, so rows of two users can never be connected. "Unique" means unique per user.

## One shape for every movement

An entry moves an amount **from** somewhere **to** somewhere. A blank side means the outside world.

| What happened | From | To | Category |
| --- | --- | --- | --- |
| Bought groceries | HDFC | | Groceries |
| Salary | | HDFC | Salary (income) |
| Refund to card | | Card | Shopping (expense) |
| ATM withdrawal | HDFC | Cash | |
| Paid card bill | HDFC | Card | |
| Lent to Aman | HDFC | Aman | |
| Aman paid back | Aman | HDFC | |
| Riya paid for my lunch | Riya | | Food |
| Wrote off Aman's loan | Aman | | Written off |

What this gives us:

- **Card bills are never counted twice.** The purchase was the expense; the bill is a transfer.
- **Refunds reduce spending.** Money in with an expense category lowers that category and isn't income.
- **Lending isn't spending.** It becomes an expense only if written off.
- A person's balance above zero means they owe you. Below zero, you owe them.
- A card's balance is below zero while you owe the bank.

**Splitting a bill.** ₹1,200 dinner on a card, shared by three, is one group of three entries: ₹400 Card → outside (Food), ₹400 Card → Aman, ₹400 Card → Riya. The card shows ₹1,200, your food spending shows ₹400.

## Tables

**`accounts`**: `id`, `kind` (`bank` `card` `cash` `wallet` `person`), `name`, `institution`, `last4`, `note_colour`, `opening_paise`, `opening_on`, `archived_at`. Cards also have `limit_paise`, `statement_day`, `due_day`.

**`account_hints`**: `account_id`, `kind` (`last4` `upi_id` `name`), `value`. Used to match a receipt to an account or person. Unique on `kind, value`.

**`categories`**: `id`, `name`, `kind` (`expense` `income`), `icon`, `archived_at`.

**`merchants`**: `id`, `name`, `default_category_id`.

**`merchant_aliases`**: `merchant_id`, `value` (cleaned name or UPI ID, unique).

**`entry_groups`**: `id`, `occurred_at`, `merchant_id`, `note`, `source` (`manual` `share` `import`), `version`, `created_at`, `updated_at`, `deleted_at`. One real-world payment.

**`entries`**: `id`, `group_id`, `from_account_id`, `to_account_id`, `amount_paise`, `category_id`.

**`payment_refs`**: `kind` (`upi_ref` `app_txn_id`), `value`, `group_id`. Unique on `kind, value`; this is what blocks duplicates.

**`dues`**: `id`, `person_account_id`, `amount_paise`, `due_on`, `note`, `settled_at`.

**`users`**: `id`, `email` (unique), `name`, `password_hash`, `role` (`admin` `member`), `blocked_at`, `created_at`. Deleting a user deletes all their rows.

**`devices`**: `id`, `user_id`, `name`, `token_hash` (unique), `created_at`, `last_seen_at`, `expires_at`.

**`invites`**: `id`, `kind` (`invite` `reset`), `code_hash` (unique), `user_id` (reset only), `created_by`, `expires_at`, `used_at`.

Captures waiting for a check live on the phone only, so unconfirmed receipt text never reaches the server.

### Enforced by the database

- `amount_paise > 0`
- At least one of `from` and `to` is set, and they differ
- With one side blank, a category is required. With both set, a category is not allowed

## Card statement

- A statement covers the day after the last statement day up to and including this one. A statement day of 31 means the last day in shorter months.
- **Due now** = what was owed at the close of the last statement, minus payments and refunds since. Never below zero.
- **Unbilled** = purchases since then.

This is an estimate from your entries. Interest, fees and tax appear only once you enter them; the bank's statement is always right.

## Migrations

Migrations only add. Removing a column waits until no installed app or rollback release uses it.

## Saved cards

A `savedCard` record keeps a debit or credit card. The number, expiry, name on the card and CVV (optional) are sealed on the person's device (AES-256-GCM, with a key made from a separate card password by PBKDF2-SHA256, 600,000 rounds). The server gets the sealed text, the last 4 digits, the network and the name the person gave it. It never gets the card password.

- **Nobody can reset the card password.** Forgetting it means adding the cards again.
- **The CVV is optional**, added at the owner's request, and sealed like the number. The PIN is never asked for.
- Only the latest version is kept in `revisions`, so a deleted card or an old password leaves nothing in the live database. Older backups still hold the sealed text until they expire.
- Exports leave cards out.
- The website's code comes from the server, so someone who took over the server could change it to steal a card password as it's typed. The Android app carries its own code and doesn't have this weakness.

## Repeats

A `repeat` record is a payment that comes again every week, month or year: its next day, and what it was last time. It never makes a payment by itself. Saving one time writes the payment and moves `nextOn` forward together. That payment's id is made from the repeat's id and the day, so two phones saving the same month's rent can't make two payments.

The Android app can remind at about 9 in the morning: on the day of a repeat, and two days before a card bill, from the person's own book and their family's. The alarms are made on the phone and name no amounts. Everyone in a family with reminders on gets the family's.

An app older than a record's kind keeps the record and doesn't show it.

## Budgets and safe to spend

A `budget` record is the most to spend on one category in a month. Its id is made from the category, so two devices can't make two. What was spent is always worked out from the payments.

Safe to spend isn't stored. It's money in banks, wallets and cash, less everything owed on credit cards, less repeating payments due before the next repeating income (or the end of the month). Payments still pending count as gone. See `packages/core/src/safe.ts`.

## Family book

A family is a second book that several people share. It has its own tables (`family_records`, `family_revisions`, `family_ops`), the same shape as a person's, so a mistake in one lookup can't mix the two. Sync works the same way, at `/families/<id>/sync`.

- **Everyone in it sees and changes all of it.** Nobody sees another person's own book. Saved cards are refused.
- One family each. The owner invites with a code that works once, for a week, and can remove people. Removing someone cancels every unused code.
- **Paid for the family:** a payment from someone's own account can also be put in the family's book, with the same id, as paid by them. They are a person account there (its id is their user id), so the family owes them until it pays them back. Only the shop, amount, category and day are copied. Editing, refunding or deleting it in their own book does the same in the family's; a change made in the family's book stays there. See `packages/core/src/family.ts`.
- `revisions.device` holds the person's name, so each payment shows who added or changed it.
- When the owner leaves, whoever joined first after them takes over. When the last person leaves, the book is deleted.
- A phone keeps each book in its own encrypted file, named after the person and the family. Someone who was removed loses the copy when their phone next reaches the server; until then they can read what it last held.
- Whoever runs the server could still read it, as with everything except saved cards.
