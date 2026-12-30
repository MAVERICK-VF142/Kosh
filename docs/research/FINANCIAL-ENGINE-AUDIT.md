# Financial engine audit

Judged as if Kosh had to keep one person's books for 20 years. It audits `docs/DATABASE.md`; **no financial code exists yet**, so every fix below is free to make now.

## Verdict

The core idea is right: each entry moves a positive amount of whole paise **from** one place **to** another, and balances are calculated. Keep it.

But the design as written **would produce wrong or unexplainable reports in seven situations**, and it can't prove any balance is correct. It is not ready to build.

## Which model?

| Model | For | Against |
| --- | --- | --- |
| Single entry (amount + sign) | Simple | Transfers are two unlinked rows; card bills get counted twice |
| Classic double entry (debit and credit lines) | Handles anything; auditors know it | Two or more rows per payment; every rule "lines sum to zero" can be broken by a bug or partial sync |
| **From → to, in groups** (Kosh) | One row can't be unbalanced. Equivalent to double entry, because the blank side stands for an income or expense account | One row has one amount, so currency exchange needs an extra field |

**Keep from → to.** It is the same shape Firefly III uses ("each transaction must have a source and a destination", [docs](https://docs.firefly-iii.org/explanation/financial-concepts/accounts/)). The unit that is saved, synced, edited and deleted is always the **group**, never a lone entry.

**Evidence:** 20,000 random histories of up to 40 movements (expenses, income, refunds, transfers across bank, card, cash and people) were generated. In all of them, closing net worth equalled opening net worth + income − net spending. Adjustments and pending payments weren't part of that test.

## Defects in the current design

| # | Defect | What goes wrong | Fix |
| --- | --- | --- | --- |
| 1 | **No adjustment type.** Correcting a balance needs a category | A ₹2,000 cash miscount appears as ₹2,000 of spending or income | `kind = adjustment`; changes the balance, shown on its own line, never in income or spending |
| 2 | **No status** | Pending and failed payments are either missing or treated as spent | `status`: `pending`, `posted`, `void` |
| 3 | **Editing overwrites; no history** | In 2031 nobody can tell why 2027 changed | Append-only `group_revisions` with who, when, device, before and after |
| 4 | **No reconciliation** | Kosh can be wrong for years without anyone knowing | `checkpoints`: "on this date the bank said X", then lock |
| 5 | **Opening balance rules undefined** | An entry dated before `opening_on` is counted twice: once itself, once inside the opening figure | Refuse it, and offer to move the opening date and recalculate |
| 6 | **No loan or investment accounts** | A ₹5,000 SIP or a full EMI looks like spending | Add kinds `loan` and `asset` |
| 7 | **Refunds aren't linked** | A March refund for a January purchase makes March look cheap; refunding more than was paid is possible | Optional `refund_of`; warn when refunds exceed the purchase |
| 8 | **Deleted payments keep their reference** | Sharing one again says "Already saved" and links to something deleted | Offer **Restore** |
| 9 | Docs say UUIDv7; the paused code uses random v4 (`randomUUID`) | Harmless for users and devices, but the documents and code disagree | Use v7 for synced money records |

## Rules that must never break

These become automatic tests and, where possible, database constraints.

1. Every amount is a whole number of paise greater than zero.
2. Every entry has at least one side, and never the same account on both.
3. One blank side needs a category or `adjustment`. Two filled sides allow neither.
4. An account's balance = opening + in − out, counting only `posted` entries of groups that aren't deleted.
5. **Closing net worth − opening net worth = income − net spending + adjustments**, for any user and period.
6. A transfer never changes net worth, income or spending.
7. A group is saved, synced, edited and deleted whole.
8. Saving the same change twice equals saving it once.
9. Every change leaves a revision. Revisions are never edited.
10. A locked entry can't change unless the user unlocks it, and that breaks the checkpoint visibly.
11. No entry links two users' data.
12. No figure read by a machine is saved until it was certain or shown to the user.
13. A cached total can always be deleted and rebuilt to the same number.

## Correct treatment, by example

"Spend" and "Income" are this month's report. Net = effect on net worth.

| Event | From → To | Category | Spend | Income | Net |
| --- | --- | --- | --- | --- | --- |
| Groceries ₹500 by UPI | HDFC → | Groceries | +500 | | −500 |
| Same, RuPay card on UPI | Card → | Groceries | +500 | | −500 |
| Salary ₹50,000 | → HDFC | Salary | | +50,000 | +50,000 |
| Own-account transfer ₹5,000 | HDFC → SBI | | | | 0 |
| ATM ₹2,000 with ₹20 fee | HDFC → Cash 2,000; HDFC → 20 | —; Bank fees | +20 | | −20 |
| UPI Lite top-up ₹500 | HDFC → UPI Lite | | | | 0 |
| Tea ₹20 by UPI Lite | UPI Lite → | Food | +20 | | −20 |
| Card bill ₹8,000 | HDFC → Card | | | | 0 |
| Card late fee ₹590 | Card → | Bank fees | +590 | | −590 |
| Full refund ₹1,000 | → Card | Shopping | −1,000 | | +1,000 |
| Partial refund ₹300 | → Card | Shopping | −300 | | +300 |
| Dinner ₹1,200 for three | Card → 400; Card → Aman 400; Card → Riya 400 | Food; —; — | +400 | | −400 |
| Aman repays ₹400 | Aman → HDFC | | | | 0 |
| Riya paid my ₹150 lunch | Riya → | Food | +150 | | −150 |
| I borrow ₹3,000 from Riya | Riya → HDFC | | | | 0 |
| Aman's ₹400 written off | Aman → | Written off | +400 | | −400 |
| Riya forgives ₹150 I owe | → Riya | Gift received | | +150 | +150 |
| EMI ₹10,000 (interest 2,500) | HDFC → Loan 7,500; HDFC → 2,500 | —; Interest | +2,500 | | −2,500 |
| SIP ₹5,000 | HDFC → Mutual fund | | | | 0 |
| Cash is ₹300 short | Cash → | *adjustment* | | | −300 |
| Failed, never debited | nothing saved | | | | 0 |
| Debited, returned next day | HDFC → ; → HDFC (linked) | same | 0 | | 0 |
| Pending ₹500 | HDFC → (pending) | Food | | | 0 until posted |

## Life of a payment

```
captured ──► draft ──► pending ──► posted ──► locked
 (phone only)   │         │           │ ▲        │
                ▼         ▼           ▼ │undo    ▼ unlock (recorded)
             dismissed   void       deleted    posted
```

- A void or deleted group stays, marked. Its history stays with it.
- Changing a **posted** group writes a revision and changes the group in place. Full immutability (reversing entries) is right for a company and confusing for a person; revisions give the same traceability.
- Deleting an **account** that has entries isn't allowed; it's archived. Deleting the **user** removes everything, on purpose.

## Reconciliation

1. User types or imports the bank's balance on a date.
2. Kosh shows its own balance and the difference.
3. It helps find the cause: pending items, likely duplicates, a single entry equal to the difference, digits swapped (difference divisible by 9).
4. When they match, everything up to that date is locked and the account shows "Matches your bank on 31 Dec".
5. If the user gives up, the rest becomes one visible adjustment.

This follows [Actual's reconcile and lock](https://actualbudget.org/docs/accounts/reconciliation/) and [Firefly III's reconciliation entries](https://docs.firefly-iii.org/how-to/firefly-iii/finances/reconcile/).

## Dates

An entry has **when it happened**, used for reports. A statement line may add **when the bank posted it**, used only for reconciling. A payment at 11:58 pm on the 31st otherwise breaks month-end matching. Months follow Indian time.

## Duplicates

1. Same reference and same direction: the same payment.
2. Same reference, debit from one own account and credit to another: one transfer.
3. No reference, same account, amount and near time: ask. **Never merge or drop on a guess**; two ₹20 teas in ten minutes are real.
4. Statement line against an existing entry: match on account, amount and date within 3 days; prefer reference. Ambiguous means ask.

## Currency

**Keep INR only.** A foreign card payment is recorded at the rupee amount the bank charged, with the original in the note. Historical exchange rates bring a data source, rounding rules and gain/loss reports for few users. Adding a `currency` column later is an additive change, so nothing is lost by waiting.

## Size over 20 years

Simulated: 10 payments a day for 20 years = 73,000 payments, **48 MB**. Adding up every balance from scratch took **230 ms on this laptop**, so a cheap phone will be visibly slower. Store a balance per account per month as a cache, and rebuild it whenever something earlier changes (rule 13).

## Proposed schema change

Additions to `docs/DATABASE.md`:

- `accounts.kind` gains `loan`, `asset`
- `entries.kind`: `normal`, `adjustment`
- `entry_groups`: `status`, `posted_on`, `refund_of`, `locked_by`
- `group_revisions`: `id`, `group_id`, `version`, `device_id`, `at`, `snapshot`
- `checkpoints`: `id`, `account_id`, `on_date`, `bank_balance_paise`, `created_at`
- `month_balances`: cache only, never synced
