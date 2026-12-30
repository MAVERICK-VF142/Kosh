# Kosh

A money manager for bank accounts, credit cards, cash and money lent to people. Share a UPI payment to it and it fills in the entry for you. Several people can use one server; each sees only their own money.

Runs as a website and as an Android app built with Capacitor. The server is one small container on an OCI Always Free VM. GitHub Actions does all the building.

**Status:** planning. These docs are written; no app code exists yet.

| Doc | What it answers |
| --- | --- |
| [PRD](docs/PRD.md) | What Kosh does, what it doesn't, open questions |
| [Architecture](docs/ARCHITECTURE.md) | Stack, how the parts fit, security, decisions |
| [Database](docs/DATABASE.md) | Tables and the money rules |
| [Smart capture](docs/SMART-CAPTURE.md) | How a shared payment becomes an entry |
| [Design](docs/DESIGN.md) | Colours, type, screens, wording |
| [Deploy to OCI](docs/DEPLOY-OCI.md) | GitHub Actions, server setup, APK, backups |
| [Phases](docs/PHASES.md) | Build order and what "done" means for each step |
