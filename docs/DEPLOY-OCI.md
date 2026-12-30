# Deploy to OCI

Works like Gurukul: push to `main`, GitHub Actions tests and builds, the server pulls the image and restarts. **Nothing is ever built on the VM.**

> The scripts and workflows exist and are tried in GitHub Actions. The server itself isn't set up yet.

## Pipeline

| Workflow | Runs on | Does |
| --- | --- | --- |
| `ci.yml` | Pull requests, and called by `deploy.yml` | Lint, types, tests, build, dependency audit, secrets scan, and a **release drill**: deploys, backs up, restores and recovers from a broken release with real containers |
| `deploy.yml` | Push to `main` | CI → image for `amd64` and `arm64` → GHCR → asks the server to start it. By hand with an older commit: goes back to it |
| `android.yml` | Pull requests touching the app | A test APK as a download |
| | By hand, from `main` | Signed APK attached to a GitHub Release |

`deploy.sh <commit>` on the server: pull the image, back up the database, restart, wait until healthy. If it doesn't become healthy, the previous version returns automatically.

**Database changes must only add things**, because the previous version may have to run on them after a rollback.

SQLite allows one writing process, so the new version can't start beside the old one as Gurukul's does. Expect a short gap on each deploy.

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
- **Gurukul's `deploy.sh` deletes every image no container is using, including Kosh's previous release.** So going back a version is best done by running **Deploy** by hand, which can pull the image again.
- Gurukul's deploy wants 900 MB free to start its second API. Check `free -h` before adding Kosh.

## Set up once

### Server
1. Install Docker, `gpg` and (for off-server backups) `rclone`. Create `/opt/kosh`, mode 700, owned by a user `kosh` that is in the `docker` group and used for nothing else.
2. Copy `docker-compose.prod.yml` and `deploy/{lib,deploy,backup,restore,gate}.sh` into it. Copy `deploy/env.example` to `/opt/kosh/.env`, fill it in, mode 600.
3. Add your backup key as `backup.pub.asc` ([Backups](#backups)).
4. Point your subdomain's DNS at the server, add `deploy/nginx-site.conf.example` as a site, and get a certificate with certbot.
5. Open 80 and 443 in both the OCI security list and the VM's own firewall.
6. Make an SSH key only for Kosh. In `~/.ssh/authorized_keys` put this in front of it, so it can deploy and do nothing else:

   `command="/opt/kosh/gate.sh",restrict ssh-ed25519 AAAA…`
7. Nightly backup: copy `deploy/kosh-backup.*` to `/etc/systemd/system`, then `systemctl enable --now kosh-backup.timer`. Read its log with `journalctl -u kosh-backup`.

The scripts are copied by hand on purpose: GitHub can't change what runs on the server. If they change, the deploy shows a warning.

### GitHub

Settings → Secrets and variables → Actions.

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `DEPLOY` | `on`. **Until then, deploys stop after building the image** |
| Secret | `OCI_HOST`, `OCI_USER` | Server address and SSH user. Secrets, because logs of a public repository are public |
| Secret | `OCI_KNOWN_HOSTS` | Output of `ssh-keyscan <server>`, checked against the server |
| Variable | `PUBLIC_ORIGIN` | `https://<your-domain>`, filled in for you in the app |
| Secret | `OCI_SSH_KEY` | The private key from step 6 |
| Secret | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` | Signing key for the app |

No registry password is needed: each deploy uses GitHub's own token, which stops working when the job ends. App settings stay in the server's `.env`.

To make the signing key, once, on your computer:

```
keytool -genkeypair -keystore kosh.jks -alias kosh -keyalg RSA -keysize 4096 -validity 20000 -dname "CN=Kosh"
base64 -w0 kosh.jks
```

### First admin

In `/opt/kosh`, after the first deploy. The password is asked for, so it doesn't land in shell history. Keep the recovery code it prints.

```
TAG=$(cat .release) docker compose -f docker-compose.prod.yml exec kosh node cli.mjs create-admin you@example.com "Your name"
```

Everyone else joins from an invite link made in **Settings → People on this server**.

## Android app

Built with Node 24 and Java 21, as in Gurukul. You don't need Android Studio or the SDK on your computer. The app carries its own web files and calls `https://<your-domain>/api/v1`; the API allows the origin `https://localhost`, which is what the app uses.

**To install:** open the latest GitHub Release on your phone, download the APK, allow installs from that browser once, install. Updates install over the old version and keep its data.

- **Never lose the signing key.** Without it an update can't install over the old app. Keep a copy away from GitHub.
- The version code goes up on every release.
- **Google's developer verification** [reaches all certified Android devices in 2027](https://android-developers.googleblog.com/2026/03/android-developer-verification-rolling-out-to-all-developers.html). Installing by ADB stays possible, and Google offers a free limited account for up to 20 devices. No India date was found; check again before Phase 3.
- Release the server first, then the app. Old apps must keep working.

## Backups

- **When:** every night, and before every deploy.
- **How:** SQLite's online backup, checked, then encrypted for your **public** key and copied off the server with rclone. The server can make backups but can't open them.
- **Kept:** 30 daily and 12 monthly.

Make the key once, on your computer, and copy only the public half to the server:

```
gpg --quick-gen-key "Kosh backups" default default never
gpg --armor --export "Kosh backups" > backup.pub.asc
gpg --armor --export-secret-keys "Kosh backups" > KEEP-THIS-SAFE.asc
```

Keep the secret half in two places away from the server. **Without it no backup can be opened, by anyone.**

To restore, from the computer with the key:

```
gpg --decrypt kosh-….db.gpg | ssh you@server /opt/kosh/restore.sh
```

The replaced database is kept beside the new one. Try this once a month with a copy.

## If something breaks

| Need | Do |
| --- | --- |
| See the logs | In `/opt/kosh`: `TAG=$(cat .release) docker compose -f docker-compose.prod.yml logs --tail 100` |
| Go back a version | Run **Deploy** by hand with the older commit, or `./deploy.sh $(cat .release.previous)` on the server |
| Restore data | See [Backups](#backups) |
