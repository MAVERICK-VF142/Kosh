# Executive verdict

30 December 2026

**Kosh is a good plan with one strong idea, some wrong assumptions, and almost no product yet.** Sign-in works. Nothing that handles money exists. That makes this the cheapest moment to fix the design.

**Build it, but change three things first:** the phone's own database becomes the source of what you see, every balance can be checked against the bank, and statement import moves into version 1.

## Your twelve questions

**1. Is the architecture competitive?**
The server side, yes: small, cheap, sensible. The offline design, no. Actual Budget does local-first properly today, and PennyWise needs no server at all.

**2. Five biggest weaknesses**
1. No proof that balances are right: no reconciliation, no change history.
2. "Offline-first" isn't true in the current design, and restoring a server backup would silently lose money records.
3. The money model turns SIPs, EMIs and cash corrections into spending.
4. An admin can take over any account while the app says they can't.
5. Capture has no real receipts behind it. Everything about its accuracy is a guess.

**3. Ten most valuable improvements, in order**
1. Reconcile and lock against the bank
2. Encrypted database on the phone, with real sync
3. History of every change
4. CSV and Excel statement import
5. Adjustment, pending, loan and asset support
6. Recovery from a restored server
7. Backups only you can open; recovery codes
8. Needs-you list
9. App lock that protects the database, not just the screen
10. Alerts for UPI payments stuck beyond RBI's deadline

**4. Best at each thing** (from documentation, not hands-on use)

| | |
| --- | --- |
| Budgeting | YNAB |
| Overview and review list | Monarch |
| Local-first sync, reconcile | Actual Budget |
| Accounting rigour | GnuCash |
| Quick manual entry | Monefy, Money Manager |
| What's left to spend | PocketGuard, Simplifi |
| Rules and API | Firefly III, Lunch Money |
| Reading Indian bank data on the phone | **PennyWise** |
| Automatic Indian bank feeds | Fold |
| Card dues | CRED |

**5. What Kosh should do differently**
Show *why* a balance is what it is, and whether the bank agrees. Treat friends as accounts. Capture through sharing and statements instead of SMS.

**6. What Kosh should never do**
Move money, ask for bank passwords or OTPs, read SMS, sell loans or data, show offers, or let AI write an amount.

**7. Non-negotiable guarantees**
Whole paise. Transfers never count as spending. Nothing saved twice. Nothing lost silently. Every change recorded. Machine-read amounts are confirmed or certain. One user can never reach another. Full list: [thirteen rules](FINANCIAL-ENGINE-AUDIT.md#rules-that-must-never-break).

**8. More private than cloud rivals?**
Yes against Fold, Monarch and CRED: your server, no trackers, receipts read on the phone. **Not automatically against PennyWise or Actual**: PennyWise needs no server, and Actual can encrypt so the server can't read. Until Kosh does that, say honestly that the server's owner could read the data.

**9. Genuinely offline-first?**
Read and write locally, sync whole payments with an ID and version, let the server set the order, and recover from restores. [Design](OFFLINE-SYNC-ARCHITECTURE.md).

**10. Why choose Kosh over…**

| Over | Because | But stay there if |
| --- | --- | --- |
| YNAB, Monarch | Made for UPI, cash, lending; free; yours | You want coaching or US bank feeds |
| Actual | Indian payments, people, a phone-first app | You love envelope budgeting |
| Money Manager | Capture, sync, proof against the bank | One phone and manual entry suit you |
| Fold | No company holds your data; covers cash and UPI Lite | You want zero effort |
| **PennyWise** | Doesn't need SMS, several devices, website, reconcile and lock | One Android phone and mostly payments above ₹500 |

**11. Smallest excellent v1**
Accounts, manual entry, splits and lending, cards with dues, share-to-save for your own UPI apps, CSV and Excel import, reconcile and lock, search, one month view, export, encrypted sync between your devices. **No budgets, no charts beyond two, no reminders.**

**12. Long-term architecture**
Encrypted databases on each device, a small server that passes changes along, and eventually can't read them. Same stack, same single container.

## Should you build it at all?

**If you only want to track your own spending, install PennyWise today**; it's free and good. Build Kosh if you want several people and devices on your own server, books you can prove, and the satisfaction of owning it. Those reasons hold up. "No app does UPI privately" doesn't.

## Decisions

**Approved on 30 December 2026**, except number 5: the animation stays, and the look becomes bolder and more modern ([Design](../DESIGN.md)).

| # | Question | My recommendation |
| --- | --- | --- |
| 1 | Phone's database first, with real sync? | **Yes.** Everything else rests on it |
| 2 | Statement import in v1? | **Yes** |
| 3 | Who will use the server? | Family and close friends: current plan. Anyone else: end-to-end encryption first, and legal advice |
| 4 | Can the admin reset passwords? | Only as a last resort, always shown to the user |
| 5 | Cut the folding animation and Home's extra sections? | **Yes** |
| 6 | AI through free APIs? | **Not in v1.** Later, only to suggest a category for a shop name. Google and NVIDIA's free terms [forbid sending personal data](OPTIONAL-AI.md), so never receipts |

And I need **real, anonymised receipts and one CSV or Excel statement per bank**. No amount of planning replaces them.

## Limits of this study
- No rival app was installed or used; some prices and features come from secondary sources and are marked.
- No users were interviewed. No complaints forum was read in bulk.
- Nothing ran on an Android phone or the real server.
- The legal points are reading, not advice.
