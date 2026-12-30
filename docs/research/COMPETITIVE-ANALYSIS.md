# Competitive analysis

Researched 30 December 2026. All links were opened or returned by search on that date.

## How far to trust this

- **[V]** from the maker's own site, docs, store page or repository, read directly or as quoted by search. **[S]** from reviews, news or other third parties. **[?]** not verified.
- Nobody installed or used these apps for this study. Judgements about feel come from documentation and reviews.
- Many "2026 review" pages are written by rival apps. They are used only where nothing better existed, and marked [S].
- Some sites (Firefly III, TechCrunch, Fold help, INDmoney and others) block automated reading. Those were read through search excerpts, not in full.
- The brief lists 24 questions per app. Where a cell says [?], no reliable answer was found. It hasn't been guessed.

## The short version

1. **Kosh's closest rival is PennyWise, not YNAB.** It is free, open source, Indian, private, and already does much of what Kosh plans. Any claim that Kosh is "unique because it's private and understands UPI" is false today.
2. **PennyWise and every other SMS-based app are about to get worse in India.** From 1 January 2027 banks may stop sending SMS for payments of ₹500 or less ([details](INDIAN-FINTECH-ECOSYSTEM.md#the-sms-change)). Those are most of the small payments people forget.
3. **Account Aggregator apps (Fold, INDmoney, CRED Money) avoid that problem**, but a self-hosted project is not allowed to use that system.
4. **The gap:** no app found combines provable balances, offline use on several devices, your own server, and capture that doesn't depend on SMS.

## International apps

| App | Philosophy | Price | Strong at | Weak at |
| --- | --- | --- | --- | --- |
| [YNAB](https://www.ynab.com/pricing) | Give every rupee a job | $109/yr or $14.99/mo [V] | Budgeting method, card money set aside, teaching | Price, learning curve [S]. No Indian bank support found [?]. Offline use: sources disagree [?] |
| [Monarch](https://www.monarch.com/pricing) | One home for household money | $99.99/yr Core, $199.99/yr Plus [V] | Overview, couples, "Needs review" | Bank connections break [S], price, solo users pay for household tools |
| [Copilot](https://www.copilot.money/faq) | Polished and automatic | About $95/yr [S] | Look, learned categories, refund matching [V] | iPhone, iPad, Mac and web only; US banks [V] |
| [Simplifi](https://www.quicken.com/products/simplifi/) | Low-effort spending plan | $3.99/mo promotional, $6.99 regular, billed yearly [V] | "What's left to spend" | US-centred; little depth for analysis [S] |
| [PocketGuard](https://pocketguard.com/blog/pocketguard-vs-quicken-simplifi/) | How much is safe to spend? | $74.99/yr [S] | One clear number | Little beyond that number [S] |
| [Empower](https://thecollegeinvestor.com/4757/empower-review/) | Free tool that sells advice | Free [S] | Net worth, retirement | Repeated sales calls [S] |
| [Rocket Money](https://financebuzz.com/rocket-money-vs-simplifi) | Cancel subscriptions | Free, premium about $4–14/mo [S] | Finding subscriptions | Confusing negotiation fees [S] |
| [Lunch Money](https://lunchmoney.app/) | Web tool for tinkerers | About $100/yr [S] | Multi-currency, rules, API | Weak on mobile [S] |
| [Actual Budget](https://actualbudget.org/docs/getting-started/sync/) | Local-first envelopes | Free, self-hosted [V] | Works offline, optional end-to-end encryption, reconcile and lock [V] | Native phone apps still seeking testers [V]; one shared password by default [?]; nothing for UPI |
| [Firefly III](https://docs.firefly-iii.org/explanation/financial-concepts/transactions/) | Bookkeeping for the self-hoster | Free [V] | Source and destination on every entry, rules, reconciliation entries [V] | Web only, third-party phone apps; sharing means sharing a login [V] |
| [Money Manager Ex](https://moneymanagerex.org/) | Traditional desktop ledger | Free [V] | Encrypted file, Android app, bring your own cloud [V] | Dated feel [S]; sync is a file you copy |
| [Wallet](https://getfinny.app/blog/wallet-budgetbakers-review-2026) | Bank sync plus manual | Freemium, prices conflict [S] | European banks | Complicated screens [S]; Indian banks [?] |
| [Spendee](https://www.spendee.com/pricing/) | Pretty and shared | Free; Plus $27.99/yr; Premium $35.99/yr [V] | Shared wallets | Free tier has one cash wallet [V]; bank sync complaints [S] |
| [Toshl](https://toshl.com/pricing/) | Friendly manual tracking | Freemium [V] | Many import formats [V] | Free tier limited to 2 accounts, 2 budgets [V] |
| [Goodbudget](https://goodbudget.com/signup) | Shared envelopes | Free; $80/yr [V] | Couples agreeing on a plan | Bank sync is US only [V] |
| [EveryDollar](https://costbench.com/software/personal-finance/everydollar/free-plan/) | Zero-based, Ramsey method | Free; $79.99/yr [S] | Simplicity | US only for sync [S] |
| [HomeBank](https://www.gethomebank.org/en/features.php) | Light desktop tool | Free [V] | Import with duplicate detection [V] | Desktop first |
| [GnuCash](https://www.gnucash.org/features.phtml) | Real accounting | Free [V] | True double entry, reconciliation, scheduled entries [V] | You must think like an accountant |

## Indian apps

| App | Status and approach | Lesson for Kosh |
| --- | --- | --- |
| [PennyWise](https://github.com/sarim2000/pennywiseai-tracker) | Free, AGPL. Reads bank SMS on the phone; 188 banks in 27 countries. Imports PDF, Excel and CSV statements. Splits, loans by person, budgets, receipts, on-device assistant [V]. Pro ₹699/yr or ₹2,000 lifetime; everything unlocked on F-Droid [V] | The bar to beat. Weak points: depends on SMS, one phone at a time, no server of your own |
| [Fold](https://fold.money/) | Account Aggregator. "No SMS scraping" [V]. Free, Plus about ₹999/yr [S] | Best automation available. Its own help pages list [bank refresh failures, wrong or missing transaction IDs](https://www.fold.money/blog/account-aggregator-challenges-path-forward) and [no joint accounts](https://help.fold.money/hc/en-us/articles/17395308835986-Known-Issues-Banks) (2024) [S] |
| [axio](https://www.axio.co.in/) (was Walnut) | SMS based. [Bought by Amazon, September 2025](https://www.aboutamazon.in/news/company-news/amazon-acquires-axio) [V]. Now sits beside loans and pay-later [V] | Trackers owned by lenders become shops for loans |
| [CRED Money](https://techcrunch.com/2024/07/24/cred-launches-personal-finance-manager-for-indias-affluent/) | Account Aggregator, launched July 2024 [S]; card tracking reads SMS and email [S] | Best at card dues; closed, reward-driven |
| [INDmoney](https://www.indmoney.com/features/track-bank-account) | Account Aggregator, investments first [S] | Strong net worth; spending is secondary |
| ET Money | Investments; SMS plus manual tracking [S] | Not a tracker at heart |
| [Fi Money](https://techcrunch.com/2026/03/11/india-neobank-fi-winds-down-banking-services-on-its-platform) | Wound down banking in March 2026 [S] | Your records shouldn't depend on a startup surviving |
| [Jupiter](https://apps.apple.com/in/app/jupiter-money/id1507748747) | Banking and cards app with insights [S] | Only sees itself well |
| [Money View](https://moneyview.in/money-manager) | SMS tracker beside a loan business [S] | As axio |
| [Money Manager (Realbyte)](https://apps.apple.com/us/app/id564730202) | Manual, calls itself double entry; PC view over Wi-Fi [V] | Proof that fast manual entry is enough for many. Device sync is an extra subscription and a repeated complaint [S] |
| [Monefy](https://apps.apple.com/app/id1212024409) | Very quick manual entry; syncs through your Drive or Dropbox [V] | Entry speed wins users; unreliable sync loses them [S] |
| [Cashew](https://github.com/jameskokoska/Cashew) | Open source, polished, debts and credit, Drive sync [V] | Best-looking open rival. Not accepting contributions [V] |
| [Splitwise](https://au.trustpilot.com/review/splitwise.com) | Shared expenses | Daily limits on the free tier made people angry [S] |

## Comparison matrix

Scores are this study's judgement from the evidence above: 3 strong, 2 adequate, 1 weak, 0 absent, ? unknown. "Kosh plan" scores the documents, not working software. **Kosh today would score 0 almost everywhere: it can sign you in and nothing else.**

| | YNAB | Monarch | Actual | Firefly | GnuCash | Money Mgr | Cashew | PennyWise | Fold | Kosh plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Financial correctness | 3 | 2 | 3 | 3 | 3 | 2 | 2 | 2 | ? | 2 |
| Speed of entry | 2 | 2 | 2 | 1 | 1 | 3 | 3 | 3 | 3 | 2 |
| Offline | ? | ? | 3 | 0 | 3 | 3 | 3 | 3 | ? | 2 |
| Privacy | 1 | 1 | 3 | 3 | 3 | 3 | 2 | 3 | 1 | 2 |
| Data ownership | 1 | 1 | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 3 |
| Sync across devices | 3 | 3 | 3 | 3 | 1 | 1 | 2 | 1 | ? | 2 |
| Budgeting | 3 | 3 | 3 | 2 | 1 | 2 | 3 | 2 | 1 | 0 |
| Reports | 2 | 3 | 3 | 3 | 3 | 2 | 2 | 2 | 2 | 1 |
| Credit cards | 3 | 2 | 2 | 1 | 2 | 2 | 1 | 2 | 2 | 2 |
| Indian payments | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 3 | 3 | 3 |
| Customising | 2 | 2 | 3 | 3 | 3 | 2 | 3 | 3 | 1 | 1 |
| Accessibility | ? | ? | ? | ? | ? | ? | ? | ? | ? | 2 |
| Price for an Indian user | 0 | 0 | 3 | 3 | 3 | 2 | 3 | 3 | 2 | 3 |
| Export | 2 | 2 | 3 | 3 | 3 | 2 | 3 | 2 | ? | 3 |

## What this means

**A. Standard, so expected:** transfers that aren't spending, categories, search, splits, recurring entries, budgets, export, app lock.

**B. Done exceptionally well**

| Feature | Who | What to learn |
| --- | --- | --- |
| Reconcile and lock | Actual, GnuCash | Compare to the bank's figure, then lock what matched |
| Source and destination on every entry | Firefly III | Same shape Kosh chose |
| Card money set aside | YNAB | "Safe to spend" must already exclude card dues |
| Local-first with a server you own | Actual | The model for Kosh's sync |
| Reading Indian bank formats | PennyWise | Breadth comes from many small, tested parsers |
| Quick manual entry | Monefy, Money Manager | Amount first, nothing else required |
| "Needs review" | Monarch | One queue for everything uncertain |

**C. Done poorly by most:** restoring a backup, conflicts between devices, explaining why a balance changed, failed and reversed payments, refunds in a later month, credit cards used through UPI.

**D. Repeated complaints:** broken bank connections, price rises, sync that loses data or costs extra, upselling of loans and advice, tiring manual entry. These come largely from secondary sources.

**E. Adopt:** reconcile and lock, statement import with a balance check, a single review queue, safe-to-spend after card dues, rules made from corrections.

**F. Avoid:** loans, offers, credit scores, rewards, chat assistants, bill negotiation, envelope budgeting as a requirement.

**G. Where Kosh can win**
1. **Every balance can be explained and checked against the bank.** No Indian app found presents this as its promise.
2. **Capture without SMS:** share sheet plus statement import, just as SMS alerts shrink.
3. **Several devices, offline, on your own server.** PennyWise has the phone; Actual has the server; none found has both for India.
4. **People as accounts.** Lending, splitting and repayment live in the same books as the bank.

Being "beautiful" or "AI-powered" is not on this list. Others already are.
