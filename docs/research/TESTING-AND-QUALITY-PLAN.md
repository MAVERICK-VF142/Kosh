# Testing and quality plan

**Today:** 46 automated tests (18 money, 18 API, 10 website), all passing on this laptop. No money logic, sync, Android, accessibility or restore tests, because those parts don't exist.

## Layers

| Layer | Tool | When |
| --- | --- | --- |
| Money rules | Vitest, plus random histories with `fast-check` | Every push |
| Database constraints | Real SQLite, try to write bad rows | Every push |
| API and access | Real server in the test, as now | Every push |
| Sync | Several fake phones, a real server, injected failures | Every push |
| Parsers | Stored, anonymised samples | Every push |
| Website | Playwright at 320, 390 and 1280 px | Every push |
| Deploy, rollback, backup, restore | Real containers in GitHub Actions | Changes to `deploy/`, and weekly |
| Android | Emulator in GitHub Actions | App changes |
| Real phone | By hand, one cheap Android phone | Every release |

## Money tests

The [thirteen rules](FINANCIAL-ENGINE-AUDIT.md#rules-that-must-never-break), checked on random histories after **every** step, plus every row of the examples table there as a named test.

| Edge case | Must happen |
| --- | --- |
| Refund larger than the purchase | Warn; allow, because banks add interest |
| Refund next month | Lowers that month's category; linked to the original |
| Card overpaid | Card balance goes positive and says so |
| Statement day 31 in February | Uses the last day |
| 11:58 pm on 31 March, posted 1 April | Reported in March; reconciles in April |
| Split of ₹100 three ways | 33.34 + 33.33 + 33.33; no paisa lost |
| Delete one part of a split | Not possible; edit or delete the whole payment |
| Entry before the opening date | Refused, with an offer to move the date |
| Edit a locked payment | Asks to unlock; checkpoint shows as broken |
| Person's balance crosses zero | "Owes you" becomes "You owe" |
| Archive an account with a balance | Refused until zero, or adjusted visibly |
| Two ₹20 payments minutes apart, no reference | Asks |
| Same reference in two users' books | Both allowed |
| Amount of ₹0, or above ₹100 crore | Refused |

## Sync tests

Each scenario in [the sync design](OFFLINE-SYNC-ARCHITECTURE.md#the-eight-scenarios) becomes a test. Then a random one: three phones, random edits, deletes, dropped replies, doubled requests, restarts and one server restore. At the end every phone and the server must agree, and nothing may be missing or doubled.

## Security tests
- Every route, with: no session, another user, a blocked user, an expired session. Adding a route without this fails the build (exists today).
- 50 parallel wrong passwords: no more than 5 get checked. **The current code fails this** ([M3](SECURITY-AND-PRIVACY-AUDIT.md#medium)).
- Export with a shop named `=1+1`: opens as text.
- Search all logs after a full test run for amounts, names and emails: none.
- Release APK: not debuggable, no backup, no cleartext.
- Stolen database file from the phone: won't open without the key.

## Capture accuracy

Needs real receipts and statements from actual users: at least 10 per payment app and 2 months per bank. Without them, no accuracy claim can be made.

| Measure | Release needs |
| --- | --- |
| Wrong amount, not marked | **0** |
| Amount right | 95% |
| Direction and date right | 95% |
| All fields right, no edits | 80% |
| Failed payment offered as spending | 0 |
| Statement rows lost or added | 0; totals must match the file |

Report the number of samples beside every percentage. Zero errors in 30 receipts is encouraging, not proof.

## Speed and size

Targets, on a phone with 2–3 GB of memory and 5,000 payments:

| Measure | Target |
| --- | --- |
| Cold start to usable | 2.5 s |
| Save a payment | 100 ms |
| Search | 200 ms |
| Shared image to filled sheet | 3 s |
| App download | 40 MB |
| Server memory, 10 users | 200 MB, hard limit 300 MB |
| First sync of 5 years | 15 s on 4G |

The same tests with 73,000 payments must still work, if slower.

## Accessibility
Automatic contrast and label checks on every screen, both themes. By hand each release: TalkBack through add, share and reconcile; 200% text; reduced motion.

## Release gate

All must be true:
1. All automatic tests pass.
2. A backup from the live server was restored elsewhere and **every balance matched**.
3. Updating from the previous app version kept all data.
4. No open High security finding.
5. Two people used it for two weeks and every account reconciled to the bank with **no unexplained difference**.
