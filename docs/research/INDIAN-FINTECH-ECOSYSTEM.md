# The Indian money ecosystem

Researched 30 December 2026. **[V]** primary source read. **[S]** news or secondary. **[K]** general knowledge, not checked in this study.

## The SMS change

The most important finding of this study.

- RBI directions of 24 June 2026 require SMS alerts only for electronic transactions **above ₹500**, for transactions from **1 January 2027**. At ₹500 or below, each bank decides. [S]
- HDFC stops SMS for UPI payments of ₹500 or less from 1 January, ICICI from 7 January, Axis from 15 January. ([Business Today](https://www.businesstoday.in/india/story/making-small-upi-payments-your-bank-may-stop-sending-sms-alerts-from-january-heres-why-574883-2026-12-22), [Goodreturns](https://www.goodreturns.in/personal-finance/upi-sms-alerts-hdfc-bank-icici-bank-axis-bank-to-stop-sms-notifications-for-payments-up-to-rs-500-1555597.html)) [S]

**Result:** an app that reads SMS will silently miss small payments, so its totals will look right and be wrong. Kosh's decision not to use SMS was made for privacy. It is now also the more accurate choice.

## How money moves, and what Kosh must do

| Way to pay | What's special | Correct handling |
| --- | --- | --- |
| UPI from a bank | 12-digit reference shared by both sides [S] | Reference is the duplicate key |
| **UPI from a RuPay credit card** | Looks like UPI, but it's borrowing. One 2025 report put it at [38% of card transactions by number](https://www.magzter.com/en/stories/newspaper/Mint-Mumbai/CREDIT-CARD-UPI-LIFTS-RUPAY-VOLUME-MKT-SHARE-TO-38) [S] | Match the funding account, never assume bank |
| **UPI Lite** | The bank's passbook shows only the top-up, not each payment ([NPCI booklet](https://www.npci.org.in/PDF/npci/upi-lite/Product-Booklet.pdf)) [S] | A wallet account. Top-up is a transfer. Spends are entered or shared, and will never appear in a statement |
| IMPS | Instant, own reference | Same as UPI |
| NEFT, RTGS | Longer reference (UTR) [S] | Accept references of any length |
| Debit card | Direct from bank; ATM is a transfer to Cash | ATM fees are a separate expense |
| Credit card | Statement cycle, due date, EMI conversion | See [the engine audit](FINANCIAL-ENGINE-AUDIT.md) |
| Cash | No record at all | One-tap entry, regular count, visible adjustment |
| EMI and loans | Principal plus interest (plus GST on some charges) [K] | Principal is a transfer to a loan account; interest is the expense |
| AutoPay mandates | Debit without you acting | Recurring entry expected, matched when the statement arrives |
| Lending to friends | Very common and informal | People as accounts |

## Failed, pending and reversed payments

RBI sets the outer limits ([2019 circular](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=11693)) [V]: for UPI and IMPS transfers where the receiver wasn't credited, automatic reversal by **T+1 day**, then **₹100 per day** compensation. Merchant payments, ATM and card failures have longer limits, reported as T+5. [S] December 2026 news reports [updated rules](https://www.business-standard.com/finance/news/new-rbi-rules-100-daily-compensation-delayed-digital-payment-reversals-126122500111_1.html) that keep the ₹100 figure; the new text was not read.

What Kosh should do:
- **Pending** counts against what's safe to spend, but isn't yet spending.
- After the deadline, show it under **Needs you**: "₹500 to Sharma Store is still pending after 1 day. Your bank may owe you ₹100 a day." This is useful, cheap, and no app studied was found to offer it.
- A payment that was debited and returned shows as two linked movements, because the bank statement will show both.

## Getting the data: what is and isn't possible

| Method | Verdict | Why |
| --- | --- | --- |
| Manual entry | **Core** | Always works, including cash |
| Share a screenshot or text | **Core** | User-chosen, private, works for UPI Lite and RuPay too |
| **Statement import** | **Core. Must move from "later" to v1** | The only route that is both complete and official. Also proves balances |
| UPI app history export | **Core, same importer** | Google Pay offers a [PDF of its history](https://support.google.com/pay/india/answer/7430307?hl=en-IN); Paytm offers [PDF and Excel](https://paytm.com/blog/payments/paytm-expands-upi-statement-downloads-with-excel-format-for-easy-tax-filing-and-expense-tracking) [V]; PhonePe reported to as well [S] |
| Payment app notifications | Later, optional | Fills the gap SMS leaves, but the permission exposes OTPs and private messages, and [Android restricts it for sideloaded apps](https://9to5google.com/2024/09/12/android-15-sideloaded-apps-restrictions/) [S] |
| SMS | **Reject** | Now incomplete; exposes OTPs; [targeted by Play Protect in India](https://techcrunch.com/2024/10/03/google-pilots-blocking-some-sideloaded-apps-in-india) [S]; Play's exception is [narrow](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en) [V] |
| Reading email | Reject | Whole-mailbox access for a few alerts |
| **Account Aggregator** | **Not available to us** | RBI defines the receiving party as "an entity registered with and regulated by any financial sector regulator" ([directions](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=12936)) [V]. A self-hosted project isn't one |
| Bank login scraping | Reject | Unsafe, and asks for credentials Kosh promises never to ask for |

## Statement formats

- PDFs are usually password protected. Published password rules (for example [Adobe's guide](https://www.adobe.com/in/acrobat/roc/blog/credit-card-statement-password-guide.html)) contradict each other, even for a single bank [S]. **Ask for the password each time; never guess or store it.**
- Column layouts differ per bank and change. No trustworthy public specification was found. **Real files from each user's banks are required** before writing any importer.
- Start with CSV and Excel, which carry actual columns. PDF second.
- Reject any file where opening balance + movements ≠ closing balance. This one check catches most parsing mistakes.

## Law and policy

- **Digital Personal Data Protection Rules** were notified in November 2025; main duties start about [May 2027](https://www.barandbench.com/law-firms/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025) [S]. The Act is understood to exempt purely personal or household use [K]. Running Kosh for invited family is a very different thing from offering it to the public. **Get legal advice before opening sign-up.**
- **Android developer verification** reaches all certified devices in 2027 ([Google](https://android-developers.googleblog.com/2026/03/android-developer-verification-rolling-out-to-all-developers.html)). A free limited account covers 20 devices. No India date was found. [S]

## What local users need

- ₹1,00,000 grouping, and lakh or crore in summaries.
- A financial year of April to March, beside calendar months.
- Salary-day months: letting "my month" start on the 25th or 1st.
- Works on a cheap phone, with patchy internet, in sunlight.
- Hindi and other languages later; text must not be baked into images now.
