# Security and privacy audit

Covers the documents and the paused sign-in code on the local branch `feat/phase-0`. It is a design and code review with local tests, **not a penetration test**. The Android project, deploy scripts and all money features don't exist yet, so they couldn't be tested.

## Verdict

Sign-in is better than typical for a project this size. Two things are seriously wrong: **an admin can take over any account while the app says they can't see your money**, and **the planned backup encryption doesn't protect against a hacked server**.

## Who might attack

| Attacker | Realistic? | Wants |
| --- | --- | --- |
| Someone who picks up your phone (family, colleague, thief) | **Most likely** | A look at your finances |
| Automated bots scanning the internet | **Certain** | Weak passwords, known holes |
| The person running the server | Possible once friends join | Curiosity |
| Someone who breaks into the VM, or Gurukul on the same VM | Possible | Everything |
| Malware on the phone | Possible | OTPs and banking apps; Kosh is secondary |
| A government or skilled targeted attacker | Out of scope | |

## Findings

### High

**H1. The admin can enter any account.** `POST /admin/users/:id/reset` gives the admin a link that sets a new password for anyone. The Settings screen says "You can't see anyone else's money in Kosh". An admin can, in one minute.
*Fix:* each user gets a one-time recovery code at sign-up and uses that first. If an admin reset stays, the user must see "Your password was reset by the admin on 3 Jan" at next sign-in, and the text must become honest: "The person who runs this server could access its data."

**H2. Backups are planned with a passphrase stored on the server.** Copied from Gurukul's approach. Whoever breaks into the server gets the passphrase and every old backup.
*Fix:* encrypt to a **public key** (GPG or age). The server can make backups but can't open them. The private key stays with you, in two places.

**H3. A restored backup loses recent money without warning.** See [the sync design](OFFLINE-SYNC-ARCHITECTURE.md#after-a-server-restore).

### Medium

| # | Finding | Fix |
| --- | --- | --- |
| M1 | Password only; no second step on a public server | Optional authenticator codes in v1, required for admins. Passkeys later |
| M2 | Common passwords accepted if 10 characters long | Refuse a built-in list of common ones |
| M3 | Failed-attempt counter is checked before the slow password check and raised after it, so parallel guesses slip past the limit of 5. **Confirmed:** 18 sent at once were all checked | Count the attempt first, remove it on success. The 20-a-minute limit per address contains the damage meanwhile |
| M4 | No record of security events | Per-user list: sign-ins, password changes, new devices, exports |
| M5 | Many biometric plugins only return "yes". One popular Capacitor plugin [had an advisory](https://www.miggo.io/vulnerability-database/cve/GHSA-vx5f-vmr6-32wf) for this | The fingerprint must unlock the **database key** in Keystore, not just the screen |
| M6 | CSV export can run formulas: a shop named `=HYPERLINK(...)` is live in Excel | Prefix cells starting with `= + - @`, tab or return |
| M7 | Shares a VM with Gurukul, a public app | Separate containers, networks, keys. Better: use the second free VM the Always Free tier allows |
| M8 | The deploy SSH key gives full control of the server | Key usable only for the deploy command; GitHub environment with approval |

### Checked and good
- Argon2id passwords, two at a time; an unknown email takes as long as a known one.
- Session tokens are random, stored hashed, per device, removable.
- Website cookie: HttpOnly, Secure, SameSite=Strict, `__Host-` prefix. Changes from other sites are refused (tested).
- Invites work once, even when used twice at the same moment (tested).
- A test fails if someone adds a route without listing it in the access test.
- Strict content security policy; no third-party scripts, analytics or fonts.
- Database queries are parameterised. The server makes no outgoing requests, so SSRF has nothing to work with. **Keep it that way**; the only exception considered is [optional AI](OPTIONAL-AI.md), with fixed addresses.
- No email, phone number verification or tracking.

## What happens if…

| Event | Today's plan | After the fixes |
| --- | --- | --- |
| **Phone stolen, locked** | Android's own encryption protects it | Same, plus remote sign-out |
| **Phone stolen, unlocked** | Everything visible until app lock exists | Fingerprint needed; database closed after a minute away |
| **Rooted phone** | Token and data readable | Better, not solved: malware with root can read the screen. Don't block rooted phones; warn once |
| **Server broken into** | All users' data readable; the website could be altered to steal passwords | Same for live data. The **app** carries its own code, so it can't be altered from the server. Old backups stay closed (H2) |
| **Backup leaked** | Safe only if the passphrase didn't leak with it | Useless without the private key |
| **Session token stolen** | Full reading and changing until removed. Can't delete the account or change the password without the password | Same, plus the new-device record. Revisions allow undoing the damage |
| **Signed-in user attacks the API** | Can't reach others' devices (tested). Money routes don't exist yet | Same test for every new route; database links include the user |
| **All devices lost** | Sign in from a new one; if the password is forgotten too, the admin decides | Recovery code |
| **Export obtained by someone** | Plain readable file | Warn before exporting; offer a password-protected backup file |

## Should the server be unable to read the data?

End-to-end encryption, [optional in Actual](https://actualbudget.org/docs/getting-started/sync/), would settle H1 and "server broken into" for good.

| Gains | Costs |
| --- | --- |
| Admin and intruder see nothing useful | Forgotten password + lost recovery code = data gone forever |
| Strongest honest privacy claim available | Server can't check money rules or duplicates; phones must |
| | The website could still be altered by an intruder |

**Recommendation: not in v1, but don't block it.** The [sync design](OFFLINE-SYNC-ARCHITECTURE.md) already does all calculation on the device, which is the hard part. Until it exists, state plainly that the server's owner can read the data. **If people outside your household will use this server, move it up.**

## Android checklist (nothing exists yet)
- `allowBackup=false`; content hidden in recent apps; no cleartext traffic; WebView debugging off in releases.
- Database encrypted, key in Keystore, wiped at sign-out.
- Shared images deleted after reading. Clipboard never read automatically.
- Accept shares from any app as **untrusted input**: size limits, no HTML rendering.
- Permissions: internet and biometrics only.

## Privacy rules
1. Receipt images and unconfirmed text never leave the phone.
2. No analytics or crash reporting service. ML Kit may send usage metrics to Google ([disclosure](https://developers.google.com/ml-kit/android-data-disclosure)); say so in the app, and keep Tesseract, which [PennyWise uses](https://github.com/sarim2000/pennywiseai-tracker), as the alternative.
3. Logs hold routes and errors, never amounts, names or emails.
4. Deleting an account removes it from the live database at once and from backups as they expire (up to 12 months). The app must say this.

## Dependencies
Lockfile, audit and secret scan in CI, actions pinned by commit, as in Gurukul. Fewer packages is the best defence: the server ships two native packages.
