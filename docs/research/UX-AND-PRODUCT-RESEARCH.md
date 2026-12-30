# UX and product research

Based on product documentation, store pages and reviews, plus screenshots of Kosh's paused build at phone size. The competing apps were not installed, and no users were interviewed. Treat the design advice as informed opinion to test.

## Why good money apps feel good

| Pattern | Seen in | Why it works |
| --- | --- | --- |
| Amount first, keypad already open | Monefy | The one thing you know for sure comes first |
| One number: what's left to spend | PocketGuard, Simplifi | Answers the real question without a chart |
| A single "to review" list | Monarch | Automation is trusted because doubt has one home |
| Balance beside "matches the bank" | Actual, GnuCash | Turns trust into something visible |
| Rules learned from one correction | Copilot, HomeBank | Work shrinks over time |

**Why people leave:** tiring entry, broken connections, sync that costs extra or loses data, being sold loans. One [developer's account](https://www.indiehackers.com/post/i-built-an-expense-tracker-in-whatsapp-because-i-couldnt-stop-abandoning-apps-here-s-what-i-learned-about-intentional-friction-01776a7f3c) describes skipping one entry, then two, then stopping. Evidence here is anecdotal.

## Kosh's design, challenged

**Keep**
- Banknote colours and line patterns. Distinctive, local, and tells accounts apart.
- Spending in plain ink, not red.
- Four tabs and an Add button. Hide-amounts button. Anek Latin.

**Change**

| Problem | Seen where | Fix |
| --- | --- | --- |
| Line pattern runs behind text and hurts reading | Home, empty state | Keep the pattern to the note's right third, never under words |
| Settings title is pushed to the right edge | Settings | Back button, then title, left-aligned |
| Focus starts on the close button | Invite sheet | Start on the sheet's title or main action |
| Home has five sections | `DESIGN.md` wireframe | Three: money, needs you, recent. Month totals move to Activity |
| Notes stack hides balances once there are 5+ accounts | `DESIGN.md` | Show three; the rest as a plain list |
| Seven colours can't be unique for ten accounts | `DESIGN.md` | Name and last four digits always visible |
| "The sheet folds into the note" animation | `DESIGN.md` | **Cut.** It delays the task done most often. Show the new balance instead |

## Navigation

**Home · Activity · Add · People · Accounts.** Settings behind the avatar.

- **Home:** what you have (bank + cash − card dues), needs you, last few payments.
- **Activity:** every payment by day, search at the top, month summary, categories.
- **People:** who owes whom.
- **Accounts:** balances, "matches your bank on…", card dues, import.

No separate Reports or Budgets tab. Budgets, when they arrive, sit inside Activity's categories.

## Main flows

**Add by hand, target under 5 seconds:** amount → tap a category (six most used) → **Save**. Account defaults to the last used; date to now. Everything else is behind "More".

**Share a payment, target two taps after paying:** Share → Kosh → **Save**.

**Month-end, target under 3 minutes per account:** import statement → Kosh matches most lines → answer the few questions → "Matches your bank".

**First run:** sign in → add one account with its balance → add or share one payment. No tour. Offer the rest later.

## Needs you

One list, only things with an action: unsaved captures, uncertain amounts, conflicts between devices, payments pending too long, card dues, overdue loans. Empty is the goal: "All caught up."

## Search

One box. `sharma`, `>500`, `aman`, `card dec`, a reference number. Results show a total. Filters as removable chips.

## Charts

Two in v1: spending by category (bars, sorted) and month against month. No pies, gauges or net-worth hero graph. Every chart has the same figures as text.

## Words and numbers

- ₹1,00,000 grouping; "₹1.2 lakh" only in summaries, exact on tap.
- Dates: "Today", "Yesterday", "12 Dec", year only when it differs.
- Say what a number includes: "Spent ₹31,480. Doesn't include ₹800 you lent."
- Failure text names the next step.

## Accessibility, as release conditions
- Text contrast 4.5:1 in both themes, 48 px targets, nothing by colour alone.
- Works at 200% text size and 320 px wide.
- TalkBack reads amounts as money: "minus 249 rupees 50 paise".
- Reduced motion honoured.
- Checked by hand on a real phone, not only by tools.

## No
Streaks, badges, confetti, spending "scores", tips, offers, scolding.
