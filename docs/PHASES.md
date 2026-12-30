# Phases

> **Replaced** on 30 December 2026 by the [roadmap](research/KOSH-ULTIMATE-ROADMAP.md). Kept for reference.

Each phase ends with something usable. The next starts only when "Done when" is true.

## Phase 0: Foundation
Repo, checks, sign-in, invites, an empty app shell with the design tokens, and the whole pipeline.

**Done when:** a push to `main` goes live on your domain, a broken release rolls itself back, a test APK installs on your phone and signs in, a second person has joined by invite, and memory use has been measured on the VM.

## Phase 1: Track money by hand
Accounts, entries, transfers, categories, cards with dues, people, splits, Home, Activity, CSV and JSON export, nightly backups.

**Done when:** a week of real spending is in Kosh, tests show no user can reach another's data, every balance matches your bank, and a backup has been restored successfully.

## Phase 2: Share to save
Share target, text recognition, parser, confirm sheet, duplicates, remembered shops, offline outbox.

**Needs first:** real sample receipts ([how to provide them](SMART-CAPTURE.md#testing)).

**Done when:** at least 9 of 10 sample receipts are read correctly, no wrong amount goes unflagged, and sharing works in airplane mode.

## Phase 3: Daily driver
Signed release APK, app lock, hide amounts, charts, the note animations, accessibility check on a real phone.

**Done when:** you've used it for two weeks without opening another tracker.

## Phase 4: Extras
Choose by what you missed most: budgets, recurring payments, reminders, statement import, notification capture.
