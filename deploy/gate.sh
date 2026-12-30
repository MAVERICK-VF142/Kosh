#!/usr/bin/env bash
# The only thing GitHub's SSH key may run (docs/DEPLOY-OCI.md). It can ask for a deploy and nothing else.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
[[ ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ ([0-9a-f]{40})$ ]] || { echo "This key can only deploy." >&2; exit 1; }
commit=${BASH_REMATCH[1]}
sha256sum docker-compose.prod.yml ./*.sh | sed 's| \./| |; s/^/server-file /'
exec ./deploy.sh "$commit"
