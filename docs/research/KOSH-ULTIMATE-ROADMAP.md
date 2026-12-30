# Revised roadmap

Replaces the order in `docs/PHASES.md` if you approve it. Each phase is usable or proves something. No dates are given, because there is nothing yet to base them on.

```
0 Prove ─► 1 Books ─► 2 Sync ─► 3 Daily use ─► 4 Capture ─► v1 ─► 5 Later
```

## Phase 0: Finish the foundation, prove the risky parts
- Fix sign-in findings H1, M2, M3; write honest admin text.
- Build pipeline, signed test APK, deploy, automatic rollback.
- Backups to a public key, plus the restore test.
- **Trial:** encrypted SQLite on a real cheap phone, and in the browser, with 73,000 payments.
- **Trial:** ML Kit against Tesseract on 10 real receipts.

**Done when:** a push goes live, a broken release rolls back, a backup restores, the APK signs in on your phone, and both trials have numbers. **If SQLite fails its trial, stop and revise the plan.**

*Needs from you: server access, domain, receipts.*

## Phase 1: The books
Money rules in `packages/core`: accounts, groups, status, adjustments, history, checkpoints. No screens.

**Done when:** all thirteen rules hold on random histories and every example is a passing test.

## Phase 2: Local database and sync
Local storage, `/sync`, conflicts, `epoch`, several devices.

**Done when:** the three-phone random test passes, including a server restore.

## Phase 3: Daily use by hand
Accounts, add, edit, undo, splits, people, cards, search, month summary, reconcile, export, app lock, authenticator codes.

**Done when:** you've used it for two weeks and every account matches your bank.

## Phase 4: Capture
Share sheet, receipt readers for your apps, CSV and Excel statement import, duplicates, needs-you list, remembered shops.

**Done when:** the accuracy table in [the test plan](TESTING-AND-QUALITY-PLAN.md#capture-accuracy) is met and one full month was closed by import.

## Version 1.0
The [release gate](TESTING-AND-QUALITY-PLAN.md#release-gate) passes.

## Phase 5: Later, one at a time
Recurring and reminders ✔ → safe to spend ✔ → budgets ✔ → PDF import ✔ → household sharing ✔ (a [family book](../DATABASE.md#family-book)) → end-to-end encryption, if people outside the household use the server.

## What must come before what

| This | Needs |
| --- | --- |
| Sync | Books. Changing the shape of money after syncing is painful |
| Import | Reconcile, or there's nothing to check it against |
| Safe to spend | Card dues and recurring |
| App lock | Encrypted local database |
| Household sharing | A decision on encryption |

## Compared with the old plan
- Manual screens come after the books and sync, not before. You'll see less at first.
- Statement import joins v1; animations leave it.
- **If you want something visible sooner**, Phase 3's Accounts and Add screens can start alongside Phase 2, since they only touch the local database.
