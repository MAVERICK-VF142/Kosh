#!/usr/bin/env bash
# Puts a backup in place. Unlock it on the computer that has the private key and send it here:
#   gpg --decrypt kosh-….db.gpg | ssh you@server /opt/kosh/restore.sh
# The database being replaced is kept beside it.
. "$(dirname "$(readlink -f "$0")")/lib.sh"
[ ! -t 0 ] || { sed -n '2,4s/^# //p' "$0" >&2; exit 1; }
exec 9>.lock; flock -w 600 9
dc stop kosh
trap 'dc up -d --wait --wait-timeout 90' EXIT
# shellcheck disable=SC2016 # expanded inside the container, not here
dc run --rm -T --no-deps kosh sh -c 'umask 077; cat > /data/incoming.db && node cli.mjs restore /data/incoming.db; code=$?; rm -f /data/incoming.db; exit $code'
