# Deploy to OCI

Works like Gurukul: push to `main`, GitHub Actions tests and builds, the server pulls the image and restarts. **Nothing is ever built on the VM.**

> This is the plan. The workflows and scripts don't exist yet; they arrive in [Phase 0](PHASES.md).

## Pipeline

| Workflow | Runs on | Does |
| --- | --- | --- |
| `ci.yml` | Pull requests, and called by `deploy.yml` | Lint, types, tests, build, dependency audit, secrets scan |
| `deploy.yml` | Push to `main` | CI → image for `amd64` and `arm64` → GHCR → SSH → `deploy.sh` |
| `android-build.yml` | Pull requests touching the app | Unsigned test APK as a download |
| `android-release.yml` | Started by hand, from `main` | Signed APK attached to a GitHub Release |

`deploy.sh <commit>` on the server: pull the image, back up the database, restart, wait for `/ready`. If it doesn't become healthy, the previous version returns automatically.

SQLite allows one writing process, so the new version can't start beside the old one as Gurukul's does. Expect a short gap on each deploy; the phone app keeps working through it from its outbox.

## Fitting on the VM

Limits below come from [Oracle's Always Free page](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm), checked 30 December 2026.

| Shape | Free allowance |
| --- | --- |
| `VM.Standard.A1.Flex` (ARM) | 2 OCPUs and 12 GB in total. Many older guides still say 4 and 24 |
| `VM.Standard.E2.1.Micro` (x86) | 1/8 OCPU, 1 GB each |

The image is built for both, so either works. Target: the container stays **under 200 MB** with a hard limit of 300 MB. This is a target to measure in Phase 0. On a 1 GB VM, also add 1 GB of swap.

**Idle reclaim.** Oracle may take back Always Free machines that stay idle for 7 days (CPU, network, and on ARM also memory, all under 20%). Kosh alone is light enough to count as idle. Tested off-server backups are the protection, so a lost VM costs an hour and not your data.

### Sharing the VM with Gurukul

- Kosh uses `/opt/kosh`, project name `kosh` and `127.0.0.1:8090`. Gurukul keeps `/opt/usms` and 8080.
- Kosh's cleanup removes only old `kosh` images.
- **Gurukul's `deploy.sh` deletes every image no container is using, including Kosh's previous release.** So Kosh's rollback must be able to pull that image from GHCR again, unlike Gurukul's, which assumes it's still on disk.
- Gurukul's deploy wants 900 MB free to start its second API. Check `free -h` before adding Kosh.

## Set up once

### Server
1. Install Docker if it isn't there, and create `/opt/kosh` (mode 700).
2. Create `/opt/kosh/.env` (mode 600) with `PUBLIC_ORIGIN` and `WEB_PORT=8090`.
3. Point your subdomain's DNS at the server.
4. Add an nginx site forwarding to `127.0.0.1:8090`, and get a certificate with certbot.
5. Open 80 and 443 in both the OCI security list and the VM's own firewall.

### GitHub secrets

| Secret | Value |
| --- | --- |
| `OCI_HOST`, `OCI_USER`, `OCI_SSH_KEY` | Server address, SSH user, private key made for Kosh |
| `OCI_KNOWN_HOSTS` | The server's SSH host key, so deploys can't be sent to an impostor |
| `GHCR_PULL_TOKEN` | Token with `read:packages` only |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Signing key for the APK |

App secrets stay in the server's `.env` and never go to GitHub.

### First admin
Created by a command inside the container, which asks for the password so it doesn't land in shell history. Everyone else joins from an invite link made in **Settings → People on this server**.

## Android app

Built with Node 24 and Java 21, as in Gurukul. You don't need Android Studio or the SDK on your computer. The app carries its own web files and calls `https://<your-domain>/api/v1`; the API allows the origin `https://localhost`, which is what the app uses.

**To install:** open the latest GitHub Release on your phone, download the APK, allow installs from that browser once, install. Updates install over the old version and keep its data.

- **Never lose the signing key.** Without it an update can't install over the old app. Keep a copy away from GitHub.
- The version code goes up on every release.
- **Google's developer verification** [reaches all certified Android devices in 2027](https://android-developers.googleblog.com/2026/03/android-developer-verification-rolling-out-to-all-developers.html). Installing by ADB stays possible, and Google offers a free limited account for up to 20 devices. No India date was found; check again before Phase 3.
- Release the server first, then the app. Old apps must keep working.

## Backups

- **When:** every night, and before every deploy.
- **How:** SQLite's online backup, checked with `PRAGMA integrity_check`, encrypted with GPG, copied off the server with rclone. Never copy the live file directly.
- **Kept:** 30 nights and 12 months.
- The passphrase is stored away from the server. Without it no backup opens.
- `restore-drill.sh` restores the latest copy to a temporary place and compares totals. Run it monthly.

## If something breaks

| Need | In `/opt/kosh` |
| --- | --- |
| See the logs | `docker compose -f docker-compose.prod.yml logs --tail 100` |
| Go back one version | `./rollback.sh` |
| Restore data | Stop the container, restore the backup, start it again |
