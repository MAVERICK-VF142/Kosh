# shellcheck shell=bash
# Shared by the other scripts. Everything lives next to it, in /opt/kosh.
set -euo pipefail
umask 077
cd "$(dirname "$(readlink -f "$0")")"
[ -f .env ] || { echo "There is no .env here. Copy env.example first." >&2; exit 1; }
setting() { sed -n "s/^$1=//p" .env | tail -1; }
dc() { TAG=${TAG:-$(cat .release)} docker compose -f docker-compose.prod.yml "$@"; }
running() { [ -f .release ] && [ -n "$(dc ps -q --status running kosh 2>/dev/null)" ]; }
