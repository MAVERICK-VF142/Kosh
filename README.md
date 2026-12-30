# Kosh

A money manager for bank accounts, credit cards, cash and money lent to people. Share a UPI payment to it and it fills in the entry for you. Several people can use one server; each sees only their own money.

Runs as a website and as an Android app built with Capacitor. The server is one small container on an OCI Always Free VM. GitHub Actions does all the building.

**What works:** accounts, cards with their bills, cash, wallets and people; spending, income, transfers, splits, refunds and settling up; matching with the bank; search and month summaries; bank statements from CSV, Excel and PDF; repeating payments with reminders on Android; budgets and what's safe to spend; a family book to share; saved cards; pasted or shared payment messages and pictures; export; sync between devices; working offline and an app lock on Android; authenticator codes.

**Not proven yet:** the payment and statement readers were written without real receipts or bank files, so check what they fill in. Real, anonymised samples are the most useful thing to add. What's next is in the [roadmap](docs/research/KOSH-ULTIMATE-ROADMAP.md).

| Doc | What it answers |
| --- | --- |
| [PRD](docs/PRD.md) | What Kosh does, what it doesn't, open questions |
| [Architecture](docs/ARCHITECTURE.md) | Stack, how the parts fit, security, decisions |
| [Database](docs/DATABASE.md) | Tables and the money rules |
| [Smart capture](docs/SMART-CAPTURE.md) | How a shared payment becomes an entry |
| [Design](docs/DESIGN.md) | Colours, type, screens, wording |
| [Deploy to OCI](docs/DEPLOY-OCI.md) | GitHub Actions, server setup, APK, backups |
| [Roadmap](docs/research/KOSH-ULTIMATE-ROADMAP.md) | Build order and what "done" means for each step |
| [Research](docs/research/EXECUTIVE-VERDICT.md) | Why it's built this way. Where it disagrees with the older docs above, the research wins |
