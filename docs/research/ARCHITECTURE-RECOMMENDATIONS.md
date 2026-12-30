# Architecture recommendations

## Where the project really stands

| Module | Documents | Code (local branch `feat/phase-0`) |
| --- | --- | --- |
| Sign-in, invites, reset, devices, blocking | Written | **Works.** 18 API tests; checked in a browser |
| Money formatting and parsing | Written | **Works.** 18 tests |
| App shell, tabs, settings, note patterns | Written | Works at phone size; empty tabs |
| Accounts, entries, categories, cards, people | Written | **None** |
| Offline copy, outbox, sync | Sketch | **None** |
| Capture, OCR, parser | Written | **None**; no sample receipts |
| Android project | Planned | **None**; plugins chosen, never run on a phone |
| Dockerfile, workflows, deploy, backup | Planned | **None**; only the `backup` and `check` commands, untested |

**Contradictions found**
1. Docs promise UUIDv7; the code uses random UUIDs.
2. The Settings text promises privacy from the admin; the reset route breaks it.
3. `DATABASE.md` requires a category on one-sided entries, but the PRD wants visible balance corrections that aren't spending.
4. The PRD says "Sharing works with no internet", but balances come from the server.
5. `SMART-CAPTURE.md` says ₹ can be read as 2 or 7. That is plausible and **unproven**: sources report [currency symbols read as digits and wrong digits](https://forum.uipath.com/t/extracting-data-from-payment-screenshot-like-gpay-phone-pay-yono-paytm-etc/5723617) generally. Keep the safeguard, measure on real receipts.

**Measured:** server memory was **124 MB in use, 143 MB peak** after three sign-ins, on this laptop with an almost empty database. Under the 200 MB target; not yet measured on the VM. First JavaScript download is 114 KB compressed.

## Keep

| Decision | Why it holds up |
| --- | --- |
| TypeScript everywhere, shared `packages/core` | One set of money rules on phone, website and server |
| Fastify, one container | Small, understood, same as Gurukul |
| SQLite on the server | 20 simulated years fit in 48 MB. A few dozen people write rarely |
| React and Capacitor | Already working. Flutter or Kotlin would feel slightly better and cost a rewrite plus a second language |
| Building on GitHub, never on the VM | Right for the memory available |
| Reading text on the phone with fixed rules | Private, testable, free |
| Invite only | |

## Change

### 1. Local database first
- **Now:** server is the truth; IndexedDB copy planned.
- **Weakness:** no offline balances; weak storage; unencrypted.
- **Proposed:** encrypted SQLite on Android, in-memory SQLite on the website, sync as in [the sync design](OFFLINE-SYNC-ARCHITECTURE.md).
- **Better because:** instant screens, real offline, one query set, encryption possible later.
- **Size:** L. **Cost:** a larger app and website download. **Migration:** none; nothing built yet. Later, it would be a rewrite.
- **Risk:** the plugin or browser build may be slow on cheap phones. **Test this first, before anything depends on it.** Fallback: native SQLite on Android, ordinary API on the website.
- The website's security policy must also allow WebAssembly (`'wasm-unsafe-eval'`).

### 2. Money model with status, history, checkpoints
- **Now:** designed without them. **Size:** M. **Resource cost:** small. **Migration:** none today, painful after real data exists. Details in [the engine audit](FINANCIAL-ENGINE-AUDIT.md).

### 3. Sync endpoint instead of many money routes
- **Now:** planned `/accounts`, `/entry-groups`, `/summary`. **Proposed:** `POST /sync`, `GET /sync?after=`, `GET /export`; sign-in and admin routes stay.
- **Better because:** one path to protect and test instead of a dozen. **Size:** M, replaces planned work.

### 4. Backups to a public key, and restore that changes `epoch`
- **Size:** S. **Cost:** you must guard a private key. **Migration:** none.

### 5. One importer framework
Share text, receipts, CSV, Excel and later PDF all produce the same **candidate**: fields, where each came from, and how sure.

```
receipt ─┐
text ────┤► reader ► candidate ► match & duplicates ► needs you ► books
CSV/XLSX ┘            (value + source + certainty per field)
```

- Certainty has three levels, not percentages: **certain** (format and a second signal agree), **likely**, **missing**. A percentage from a hand-written rule would be invented.
- Amount is certain only when two signals agree, such as figure and words, or figure and statement line. Otherwise the user sees it marked.
- **Size:** M for the frame, then S per format.

### 6. Sign-in repairs
Findings H1 and M1–M4 in [the security audit](SECURITY-AND-PRIVACY-AUDIT.md). **Size:** S each, authenticator codes M.

## Don't change
No Postgres, Redis, queue, GraphQL, microservices, Kubernetes, or paid services. Move to Postgres only if one server process stops being enough.

## Text recognition

| Option | For | Against |
| --- | --- | --- |
| **ML Kit, bundled Latin model** | Offline, plugin supports Capacitor 9, documented | Closed source; may send usage metrics; the plugin bundles [several scripts](https://unpkg.com/@capacitor-mlkit/text-recognition@9.0.0/README.md), several MB each |
| Tesseract | Open source; used by PennyWise | Usually needs more image preparation; a plugin must be found or written |
| Cloud or language model | Reads odd layouts | Sends receipts away; can invent values; two of the three free services you named [forbid personal data](OPTIONAL-AI.md). **Rejected for receipts** |

Choose ML Kit, behind a small interface so it can be swapped. Compare both on the same real receipts, on a low-end phone, before committing.

## Monitoring, within reason
- A free external check of `/ready`.
- Backup job reports success; silence for 26 hours raises an alert.
- Weekly automatic restore test with totals compared.
- Disk, memory and last-backup time shown to the admin. No monitoring stack.

## Long term

```
Phone  ── encrypted SQLite ──┐
Phone 2 ─ encrypted SQLite ──┼── sync ── small server ── backups only you can open
Website ─ in memory ─────────┘          (later: can't read the data)
```

The server ends up knowing *who* may sync, not *what* they own.
