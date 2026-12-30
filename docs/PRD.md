# Product requirements

## The problem

Money sits in several bank accounts, credit cards and cash, and some of it is with friends. No single app shows all of it. Typing every payment by hand is the reason trackers get abandoned.

## The goal

Know where all your money is, and log a UPI payment in under five seconds.

**User:** one person, the owner. There is no sign-up page. **Currency:** INR only.

## What v1 does

### Accounts
- Add bank accounts, credit cards, cash and wallets, each with an opening balance.
- See each balance and the total across all of them.
- Correct a balance that has drifted. The difference is saved as a visible entry.
- Archive an account without losing its history.

### Money in and out
- Record an expense, income, refund or transfer between your own accounts.
- Give each entry a category, merchant, date and note.
- Search and filter by account, category, person, date and amount.
- Edit or delete any entry, with undo.

### Credit cards
- Track limit, amount used, statement day and due day.
- Paying a card bill is a transfer. It never counts as spending a second time.
- See what is due, and when.

### People
- Record money lent, borrowed and paid back, including part payments.
- Split a payment: pay ₹1,200 for three, and ₹400 is your expense while ₹800 is owed to you.
- See each person's running balance, with an optional due date.
- Write off money that isn't coming back.

### Smart capture
- Share a payment screenshot or text from any app to Kosh.
- It reads the amount, person or shop, date, reference number and account.
- You check one sheet and tap **Save**.
- The same payment shared twice is caught.
- It remembers your corrections: if you file a shop under Food once, it suggests Food next time.

Details: [SMART-CAPTURE.md](SMART-CAPTURE.md).

### Overview
- This month's income and spending, and spending by category.
- What needs attention: unsaved captures, card dues, overdue loans.

### Your data
- Export everything as CSV and JSON.
- Fingerprint lock on the phone.

## Later
Budgets, recurring payments and subscriptions, reminders, bank statement import (CSV/PDF), EMIs, reading payment notifications.

## Not planned
- Making payments or connecting to a bank. Kosh never asks for a PIN, OTP, card number or bank password.
- Investments, tax filing, multiple users, other currencies, iPhone.

## How we know it works
1. Saving a shared payment takes one tap after the share, when everything was read correctly.
2. At least 9 of 10 real test receipts have the right amount, direction and date. A wrong amount is never saved without being shown first.
3. Account balances match the bank's own figures at the end of a month.
4. Sharing works with no internet and syncs later.

## Open questions

| # | Question | Assumed until answered |
| --- | --- | --- |
| 1 | Which UPI apps, banks and cards do you use? | Google Pay, PhonePe and Paytm first |
| 2 | Is Kosh on the same VM as Gurukul? | Yes, in `/opt/kosh` on its own port |
| 3 | What domain or subdomain will it use? | Needed before the first deploy |
| 4 | Should the GitHub repo be private? It is public today | Public, so no real receipts or personal data in git |
| 5 | Is it only for you? | Yes, one user |
