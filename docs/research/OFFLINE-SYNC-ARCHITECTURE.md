# Offline and sync

## Verdict

The current plan is **offline-tolerant, not offline-first**. The server holds the truth, the phone keeps a readable copy in browser storage, and an outbox carries changes. Nothing of it is built.

What's wrong with it:

| Problem | Consequence |
| --- | --- |
| Phone copy lives in IndexedDB | Not encrypted by Kosh; durability inside Android's WebView could not be confirmed from a primary source. Not a place for the only copy of unsent money records |
| Summaries come from `GET /summary` | No internet, no balances |
| No way to ask "what changed since?" | Every device must download everything, or miss deletions |
| No plan for a restored server | **Restoring last night's backup silently loses today's payments, even though the phones still have them** |
| Captures and shared-app data live only on one phone | Fine, but undocumented to the user |

## Recommended design

**The phone's database is what the app reads and writes. The server is the meeting point and the backup.**

```
 screen ◄──► local SQLite ──► outbox ──► POST /sync ──► server SQLite
                  ▲                                        │
                  └────────── changes since N ◄────────────┘
```

- **Android:** `@capacitor-community/sqlite` 9.0.0 (supports Capacitor 9, [uses SQLCipher](https://www.npmjs.com/package/@capacitor-community/sqlite)), key held by Android Keystore.
- **Website:** the same queries on SQLite compiled for browsers (`@sqlite.org/sqlite-wasm`), **in memory only**, filled at sign-in. A browser may be a shared computer, so nothing stays behind. The website therefore needs internet to open; say so plainly.
- **Money rules** run in `packages/core` on both sides, so one calculation exists.
- `/summary` is removed.

*Needs a trial first:* start-up time and memory of both SQLite builds on a low-end phone and in the browser.

### Why not CRDTs?

[Actual uses them](https://actualbudget.org/docs/getting-started/sync/) successfully. They guarantee devices agree. They don't guarantee the result makes sense: merging "amount ₹500 → ₹50" with "split three ways" can produce a group that never existed. For money, whole groups with a version check are simpler and safer.

## The protocol

**Each change** carries: `op_id` (made once on the device), `group_id`, `base_version`, and the complete new group or a deletion.

**Server, in one database transaction per group:**
1. `op_id` seen before → return the same answer as last time.
2. `base_version` isn't current → **conflict**. Change nothing; return the current group.
3. Check every money rule and ownership.
4. Save the group, add a revision, give it the user's next `seq`.

**Client:** send the outbox oldest first, then ask for everything after the last `seq` it has. Apply each page and its new `seq` in one local transaction.

**Other rules**
- Deletions are kept as marks forever. They cost a few bytes; expiring them brings deleted money back.
- Order comes from the server's `seq`, never from device clocks. Clocks only fill in "when it happened", which the user can correct.
- Retry after 2 s, doubling to 5 minutes, with random spread. A rejected change (rule broken) isn't retried; it goes to **Needs you**.
- An item leaves the outbox only after the server confirms it.
- The app shows "3 not synced yet" whenever that is true.

### Conflicts

The server's version stays in the books. The user sees both side by side and picks one, or keeps both as separate payments. Only note and category may merge automatically, and only if the other side didn't touch them. **Amount, accounts and date never merge by themselves.**

### After a server restore

The server has a random `epoch`, sent with every reply. `restore.sh` must change it.

When a phone sees a new epoch it: keeps its data, asks for the server's list of group versions, sends back every group the server lacks or has in an older version, then continues normally. Deletions are sent too, so nothing deleted returns.

The need for this is documented by others: [SQL Server's guidance](https://technet.microsoft.com/en-US/library/cc280447(v=sql.100)) uses a database version ID that clients check, and [Mozilla's sync team](https://www.mail-archive.com/sync-dev@mozilla.org/msg01575.html) warned about deleted items returning.

## The eight scenarios

| Scenario | Current plan | Recommended design |
| --- | --- | --- |
| 1. 20 payments offline | Works; balances don't update | Saved and counted at once; sent in order later |
| 2. Same payment edited on two devices | Conflict shown | Same, with clear choices; the books never hold a mixture |
| 3. Deleted offline | Undefined | A deletion with a base version. If edited elsewhere meanwhile: conflict |
| 4. Server gets a request twice | Safe for creating; edits unclear | `op_id` makes every kind safe |
| 5. Connection drops mid-sync | Undefined | Each group is all or nothing; the rest stays queued |
| 6. App crashes mid-sync | Undefined | Data and `seq` are saved together, so it repeats harmlessly |
| 7. Server restored from an old backup | **Silent loss** | Epoch triggers recovery from the phones |
| 8. New phone | Works | Sign in, download. **Unsent changes on a lost phone are gone**; the "not synced" count makes that visible |

These are design walk-throughs, not test results. [The test plan](TESTING-AND-QUALITY-PLAN.md) turns each into an automatic test.

## What is guaranteed

1. A payment shown as saved survives closing or crashing the app.
2. A payment shown as synced is on the server's disk.
3. No sync, repeat, crash or restore creates a second copy.
4. Two devices with nothing left to send show the same balances.
5. Nothing the user typed is thrown away without being shown to them.

**Not guaranteed:** unsent changes on a phone that is lost or wiped.
