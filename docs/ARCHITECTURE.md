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
| Receive shares and read images | Our own `SharedPlugin.java` with ML Kit | Reads the picture where it is, without copying it. Works offline |
| Read statements | `pdfjs-dist`, `read-excel-file` | On the device, loaded only when needed |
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

Each device works from its own full copy, and the server is where the copies meet.

- On Android the copy is an encrypted SQLite file, one per book, with its key in Android Keystore. The website keeps it in memory only, since a browser may be a shared computer.
- Every change is saved on the device first, then sent. It has an id of its own, so sending it twice changes nothing twice.
- Every record has a version. A change made on top of an old version isn't saved: the person sees both and chooses.
- A person's own book and their family's sync separately and both stay open, whichever is on screen.
- If the server is restored from a backup, devices send back what it lost.

The rules are in `packages/core/src/replica.ts`; see also [DATABASE.md](DATABASE.md).

## API

All under `/api/v1`, JSON, validated by the shared Zod schemas.

| Route | Purpose |
| --- | --- |
| `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Sign a device in or out |
| `POST /auth/signup` | Join with an invite |
| `POST /auth/reset` | Set a new password with a reset link |
| `/admin/invites`, `/admin/users` | Admin only: invite, block, reset. Never returns money data |
| `GET /devices`, `DELETE /devices/:id` | See and remove signed-in devices |
| `POST /auth/recover`, `/auth/recovery-code`, `/auth/authenticator` | Get back in without the admin; sign-in codes |
| `POST /sync` | Send changes to the person's own book and get what's new |
| `GET /records/:id/history` | Every version of one record |
| `/family`, `/family/invite`, `/family/join`, `/family/leave`, `/family/members/:id` | Start, join and leave a family |
| `POST /families/:id/sync`, `GET /families/:id/records/:id/history` | The same two for the family's book, for its members only |
| `GET /ready` | Health check used by the deploy |

## Security

This is a full record of several people's finances on a public server.

- **Separation between users:** every table with money in it is keyed by whose book it is. The person comes from the session, never from the request, and a family's book is opened only after checking they're in it. Family books have their own tables. Tests try each route as a stranger and as the wrong person, and fail when a route is added without one.
- **Who can still see data:** whoever controls the server can read the database file. Users should trust the admin with that. Only saved cards are sealed against it.
- **Joining:** invite only. Invite and reset links hold a random code, work once and expire. Only a hash is stored.
- **Sign-in:** the first admin is created from the server's command line. Passwords are hashed with Argon2id, at most two at a time so sign-ins can't exhaust the VM's memory. Repeated failures are blocked for a while.
- **Sessions:** a random token per device, stored only as a hash on the server and removable from Settings. The website uses an HttpOnly, Secure, SameSite cookie. The app keeps its token in Android Keystore-backed storage.
- **App lock:** fingerprint or screen lock when opening. The app's content is hidden in the recent-apps view.
- **Receipts:** images are read on the phone and never uploaded. ML Kit processes them on the device; Google's [data disclosure](https://developers.google.com/ml-kit/android-data-disclosure) lists the usage data the library itself may send.
- **Shared text:** anything that looks like an OTP message is refused and not stored. Shared text is treated as data and is never rendered as HTML.
- **Saved cards:** number, expiry, name and optional CVV are stored only sealed with a card password the server never gets. See [DATABASE.md](DATABASE.md#saved-cards).
- **Never stored:** PIN, OTP, statement files or their passwords, or the pictures people share.
- **Logs:** no amounts, names or receipt text. Capacitor logging is off in release builds.
- **Network:** HTTPS only. The container listens on `127.0.0.1` and only nginx is public.
- **Backups:** encrypted before leaving the server. See [DEPLOY-OCI.md](DEPLOY-OCI.md#backups).

## Decisions

| # | Decision | Reason | Cost |
| --- | --- | --- | --- |
| 1 | SQLite instead of Gurukul's Postgres | Small VM, and a few dozen people write rarely. Backup is one file | One server process. Move to Postgres if this ever needs several |
| 2 | One container for API and website | Less memory, one thing to deploy | They always ship together |
| 3 | Nothing is built on the VM | It doesn't have the memory | Deploys need GitHub to be up |
| 4 | Parse with rules on the phone, no AI service | Private, free, offline, testable | New receipt layouts need a new rule |
| 5 | No SMS or notification access in v1 | Those permissions expose OTPs, and [Android restricts them for sideloaded apps](https://9to5google.com/2024/09/12/android-15-sideloaded-apps-restrictions/) | You share each payment yourself |
| 6 | People are accounts | Lending becomes an ordinary transfer | UI must show them separately from banks |
| 7 | Invite only | A public server holding money data shouldn't take strangers | The admin must send links |
