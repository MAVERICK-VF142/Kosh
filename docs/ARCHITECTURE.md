# Architecture

```
 Google Pay / PhonePe / bank SMS
            │ Share
            ▼
 ┌───────────────────────────┐        ┌──────── OCI VM ────────┐
 │ Android app (Capacitor)   │ HTTPS  │ nginx (TLS)            │
 │  read text from image     ├───────►│   └► kosh container    │
 │  parse → confirm sheet    │        │       API + website    │
 │  offline copy + outbox    │        │       SQLite file      │
 └───────────────────────────┘        └──────────▲─────────────┘
 ┌───────────────────────────┐                   │ pull image, restart
 │ Website (same React code) ├───── HTTPS ─►     │
 └───────────────────────────┘        ┌──────────┴─────────────┐
                                      │ GitHub Actions         │
                                      │ test, build image, APK │
                                      └────────────────────────┘
```

## Stack

Same family as Gurukul, with the heavy parts removed.

| Part | Choice | Why |
| --- | --- | --- |
| Language | TypeScript, pnpm workspace | Same as Gurukul |
| UI | React 19, Vite 8, Tailwind 4, Radix | Same as Gurukul |
| Data on screen | TanStack Router and Query | Same as Gurukul |
| Android | Capacitor 9 | Node 24, minSdk 26 (Android 8+) |
| Receive shares | `@capgo/capacitor-share-target` 9 | Supports Capacitor 9 |
| Read images | `@capacitor-mlkit/text-recognition` 9 | Runs on the phone, works offline |
| API | Fastify 5 + Zod | Same as Gurukul |
| Database | SQLite, `better-sqlite3` + Drizzle | No database server to feed |

## Repo layout

```
apps/web        React app; apps/web/android is the Capacitor project
apps/api        Fastify API; also serves the built website
packages/core   Money rules, receipt parser, Zod schemas. Pure TypeScript, no I/O
deploy          deploy.sh, rollback.sh, backup.sh, restore-drill.sh
.github         ci, deploy, android workflows
```

`packages/core` is shared by both apps, so a balance or a parsed receipt is worked out in exactly one place.

## Offline and sync

The server holds the true copy. The phone keeps a readable copy in IndexedDB and an **outbox** of changes not yet sent.

- The phone creates each entry's ID, so sending it twice can't save it twice.
- The outbox is sent when the app opens, returns to the front or regains internet.
- Every entry has a version. Editing an old version returns a conflict, and the app shows both.

## API

All under `/api/v1`, JSON, validated by the shared Zod schemas.

| Route | Purpose |
| --- | --- |
| `POST /auth/login`, `POST /auth/logout` | Sign a device in or out |
| `GET /devices`, `DELETE /devices/:id` | See and remove signed-in devices |
| `/accounts`, `/categories`, `/people` | Read, add, edit, archive |
| `GET /entries` | List with filters, paged |
| `PUT /entry-groups/:id` | Save one or more linked entries together |
| `DELETE /entry-groups/:id` | Delete, with undo |
| `GET /summary?month=` | Totals, categories, things needing attention |
| `GET /export` | All data as CSV or JSON |
| `GET /ready` | Health check used by the deploy |

## Security

This is a full record of someone's finances on a public server.

- **Sign-in:** one account, created from the server's command line. Password hashed with Argon2id. Repeated failures are slowed down and then blocked for a while.
- **Sessions:** a random token per device, stored only as a hash on the server and removable from Settings. The website uses an HttpOnly, Secure, SameSite cookie. The app keeps its token in Android Keystore-backed storage.
- **App lock:** fingerprint or screen lock when opening. The app's content is hidden in the recent-apps view.
- **Receipts:** images are read on the phone and never uploaded. ML Kit processes them on the device; Google's [data disclosure](https://developers.google.com/ml-kit/android-data-disclosure) lists the usage data the library itself may send.
- **Shared text:** anything that looks like an OTP message is refused and not stored. Shared text is treated as data and is never rendered as HTML.
- **Never stored:** full card numbers, CVV, PIN, OTP. Accounts keep the last four digits only.
- **Logs:** no amounts, names or receipt text. Capacitor logging is off in release builds.
- **Network:** HTTPS only. The container listens on `127.0.0.1` and only nginx is public.
- **Backups:** encrypted before leaving the server. See [DEPLOY-OCI.md](DEPLOY-OCI.md#backups).

## Decisions

| # | Decision | Reason | Cost |
| --- | --- | --- | --- |
| 1 | SQLite instead of Gurukul's Postgres | One user, small VM. Backup is one file | Only one server process can write |
| 2 | One container for API and website | Less memory, one thing to deploy | They always ship together |
| 3 | Nothing is built on the VM | It doesn't have the memory | Deploys need GitHub to be up |
| 4 | Parse with rules on the phone, no AI service | Private, free, offline, testable | New receipt layouts need a new rule |
| 5 | No SMS or notification access in v1 | Those permissions expose OTPs, and [Android restricts them for sideloaded apps](https://9to5google.com/2024/09/12/android-15-sideloaded-apps-restrictions/) | You share each payment yourself |
| 6 | People are accounts | Lending becomes an ordinary transfer | UI must show them separately from banks |
