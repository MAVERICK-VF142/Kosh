# Feature priorities

**P0** correct and safe money. **P1** needed for a first release worth using. **P2** valuable later. **P3** maybe. **REJECT** don't build.

Size is relative: S, M, L. "Now" is the state of the paused build.

## P0

| Feature | Size | Needs | Why |
| --- | --- | --- | --- |
| Accounts: bank, card, cash, wallet, person, loan, asset | M | | Without `loan` and `asset`, EMIs and SIPs look like spending |
| Expense, income, transfer, refund, adjustment | M | Accounts | The books |
| Payment groups and splits | M | Entries | Bill splitting, EMIs, ATM fees |
| Pending, posted, void | S | Entries | Failed UPI payments |
| Lending, borrowing, repayment | S | Person accounts | Asked for from the start |
| History of every change, with undo | M | Groups | Explains any balance, years later |
| Reconcile and lock | M | History | The only proof that Kosh is right |
| Duplicate blocking by reference | S | Groups | |
| Local encrypted database | L | | Offline-first depends on it |
| Sync with operation IDs, versions, `epoch` | L | Local database | No lost or doubled money |
| Separate users | S | | *Now: working for sign-in; repeat for each money route* |
| Honest admin access, recovery code | S | | Security finding H1 |
| Backups only you can open, and a tested restore | M | | H2, H3 |

## P1

| Feature | Size | Needs | Why |
| --- | --- | --- | --- |
| Fast manual entry | M | P0 books | Cash and UPI Lite have no other route |
| Share a payment, read on the phone | L | Sample receipts | The original idea of Kosh |
| **Statement and UPI history import, CSV and Excel** | L | Real files, reconcile | **Moved up from "later".** Complete, official, and independent of SMS |
| Needs-you list | S | | Home for all doubt |
| Card limit, statement day, dues | M | Cards | Common Indian need |
| Categories; remembered shops | S | | Work shrinks with use |
| Search and filters | S | | |
| Month summary, two charts | S | | |
| Export CSV and JSON | S | | Your data stays yours. Must escape formulas |
| App lock tied to the database key | M | Local database | Most likely attacker is someone nearby |
| Hide amounts | S | | |
| Authenticator codes | M | | Public server |
| Signed APK and automatic deploys | M | | *Now: planned; Gurukul's to copy* |
| Offline marker, "not synced" count | S | Sync | |

## P2

| Feature | Size | Notes |
| --- | --- | --- |
| PDF statement import | L | After CSV and Excel prove the matching |
| Recurring and AutoPay entries | M | Expected, then matched. Suggest, never create silently |
| Reminders for card dues and loans | S | On the phone; no server push |
| Safe to spend | S | Bank + cash − dues − expected bills. Needs recurring first |
| Budgets by category | M | Simple monthly limits, no envelopes |
| Quick text entry: `250 chai cash` | S | Fixed rules, no AI |
| Net worth over time | S | Falls out of the books |
| Tags | S | Only if categories prove too few |
| Shared household accounts | L | Many will ask. Changes the privacy model, so design it with care |
| Receipt photos | M | Storage and privacy cost; on the phone first |
| Home screen quick-add tile | S | |
| Hindi and other languages | M | |
| End-to-end encryption | L | P0 if strangers join the server |

## P3

[AI category suggestions for shops](OPTIONAL-AI.md), off by default; payment notifications as a capture source; savings goals; financial calendar; multiple currencies; passkeys; read-only link for an accountant; iPhone app; merchant list shared between servers.

## REJECT

| Feature | Why not |
| --- | --- |
| SMS reading | Now incomplete below ₹500 at major banks; exposes OTPs |
| Email scanning | Whole-mailbox access for little |
| Bank login or scraping | Breaks a core promise |
| Account Aggregator | Not open to an unregulated project |
| Making payments | Regulated, and a much bigger target |
| AI that writes amounts, or a finance chatbot | One invented number destroys trust |
| Loans, offers, credit score, affiliate links | This is how Walnut and Money View stopped being trackers |
| Compulsory envelope budgeting | A philosophy, not a feature |
| Live investment prices | Another product. Record a value by hand |
| Custom dashboards | Settings instead of good defaults |
| Streaks, badges, scores | Rewards opening the app, not understanding money |
| Offline website | Leaves financial data in browsers on shared computers |
| Microservices, queues, Redis | No problem here needs them |

## Changes to today's plan

- **Up:** statement import (Phase 4 → v1); reconcile (absent → P0); change history (absent → P0); loan and asset accounts (absent → P0); authenticator codes (absent → P1).
- **Down:** the note-folding animation (signature moment → cut); notification capture (Phase 4 → P3).
- **Out:** server-side `/summary`.
