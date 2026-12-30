#!/usr/bin/env bash
# deploy.sh <commit>: backs up, starts that version, and goes back to the old one if it isn't healthy.
# A registry token may come on stdin. To go back by hand, give it an older commit.
. "$(dirname "$(readlink -f "$0")")/lib.sh"
commit=${1:-}
[[ $commit =~ ^[0-9a-f]{40}$ ]] || { echo "Use: deploy.sh <full commit id>" >&2; exit 1; }
exec 9>.lock; flock -w 600 9 || { echo "Another deploy is still running." >&2; exit 1; }
image="$(setting IMAGE):$commit"

token=; [ -t 0 ] || read -r -t 5 token || true
login=$(mktemp -d); trap 'rm -rf "$login"' EXIT
[ -z "$token" ] || docker --config "$login" login ghcr.io -u kosh --password-stdin <<<"$token" >/dev/null 2>&1
docker --config "$login" pull -q "$image" || docker image inspect "$image" >/dev/null

old=$(cat .release 2>/dev/null || true)
if running; then ./backup.sh; elif [ -n "$old" ]; then echo "Kosh isn't running, so there is no fresh backup."; fi

if TAG=$commit dc up -d --wait --wait-timeout 90; then
  echo "$commit" > .release
  [ "$old" = "$commit" ] || echo "$old" > .release.previous
  echo "Kosh $commit is live."
  # Keep this version and the one before. Other projects' images are never touched.
  docker images "$(setting IMAGE)" --format '{{.Repository}}:{{.Tag}}' | grep -vF -e "$commit" -e "${old:-$commit}" | xargs -r docker rmi >/dev/null 2>&1 || true
else
  TAG=$commit dc logs --tail 40 >&2 || true
  if [ -n "$old" ] && [ "$old" != "$commit" ]; then
    echo "That version isn't healthy. Going back to $old." >&2
    TAG=$old dc up -d --wait --wait-timeout 90
  else
    TAG=$commit dc down
  fi
  exit 1
fi
