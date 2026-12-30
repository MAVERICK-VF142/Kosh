#!/usr/bin/env bash
# Makes a checked copy of the database, locked so that only the private key you keep at home opens it.
. "$(dirname "$(readlink -f "$0")")/lib.sh"
[ -s backup.pub.asc ] || { echo "backup.pub.asc is missing (docs/DEPLOY-OCI.md, Backups)." >&2; exit 1; }
running || { echo "Kosh isn't running." >&2; exit 1; }
mkdir -p backups/daily backups/monthly
now=$(date -u +%Y-%m-%dT%H%M%SZ)
file=backups/daily/kosh-$now.db.gpg
cleanup() { dc exec -T kosh rm -f /data/backup.db; rm -f "$file.part"; }
trap cleanup EXIT

cleanup
dc exec -T kosh node cli.mjs backup /data/backup.db
dc exec -T kosh cat /data/backup.db | gpg --batch --yes --quiet --homedir "$(mkdir -p .gnupg && echo "$PWD/.gnupg")" \
  --trust-model always --recipient-file backup.pub.asc --encrypt --output "$file.part"
[ -s "$file.part" ] && mv "$file.part" "$file"

month=backups/monthly/kosh-${now:0:7}.db.gpg
[ -f "$month" ] || cp "$file" "$month"
keep() { find "$1" -name 'kosh-*.db.gpg' | sort -r | tail -n "+$(($2 + 1))" | xargs -r rm --; }
keep backups/daily 30; keep backups/monthly 12

remote=$(setting RCLONE_REMOTE)
if [ -n "$remote" ]; then rclone sync backups "$remote" --include '*.db.gpg'; else echo "Kept on this server only: RCLONE_REMOTE isn't set."; fi
echo "Backup: $file"
