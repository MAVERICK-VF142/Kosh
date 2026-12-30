# Kosh

A money manager for bank accounts, credit cards, cash and money lent to people. Share a UPI payment to it and it fills in the entry for you. Several people can use one server; each sees only their own money.

Runs as a website and as an Android app built with Capacitor. The server is one small container on an OCI Always Free VM. GitHub Actions does all the building.

**Status:** early. Sign-in, invites, recovery, the app shell and the build pipeline work. Nothing handles money yet; that's Phase 1 in the [roadmap](docs/research/KOSH-ULTIMATE-ROADMAP.md).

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
