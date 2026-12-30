#!/usr/bin/env bash
# Runs the real scripts against real containers, in GitHub Actions: deploy, back up, restore, and
# recover from a broken release. Needs Docker and gpg. Give it an image already built as kosh:test.
set -euo pipefail
src=$(dirname "$(readlink -f "$0")")
box=$(mktemp -d); export GNUPGHOME=$box/home; mkdir -m 700 "$GNUPGHOME" "$box/kosh"
reg=localhost:5055/kosh; good=$(printf 'a%.0s' {1..40}); next=$(printf 'b%.0s' {1..40}); bad=$(printf 'c%.0s' {1..40})
finish() { code=$?; (cd "$box/kosh" && TAG=$good docker compose -f docker-compose.prod.yml down -v) >/dev/null 2>&1; docker rm -f kosh-reg >/dev/null 2>&1; rm -rf "$box"; exit $code; }
trap finish EXIT
say() { printf '\n== %s\n' "$*"; }
fail() { echo "FAILED: $*" >&2; exit 1; }

docker run -d --name kosh-reg -p 5055:5000 registry:2 >/dev/null
printf 'FROM kosh:test\nCMD ["node","-e","process.exit(1)"]\n' | docker build -q -t "$reg:$bad" - >/dev/null
docker tag kosh:test "$reg:$good"; docker tag kosh:test "$reg:$next"
for _ in {1..20}; do curl -fs localhost:5055/v2/ >/dev/null && break; sleep .5; done
for t in "$good" "$next" "$bad"; do docker push -q "$reg:$t" >/dev/null; done

cp "$src"/{lib,deploy,backup,restore,gate}.sh "$src/../docker-compose.prod.yml" "$box/kosh/"; cd "$box/kosh"; chmod +x ./*.sh
printf 'IMAGE=%s\nPUBLIC_ORIGIN=https://kosh.test\nWEB_PORT=18090\n' "$reg" > .env
gpg --batch --quiet --passphrase '' --quick-gen-key 'Kosh test' default default never
gpg --armor --export 'Kosh test' > backup.pub.asc
users() { docker compose -p kosh exec -T kosh node -e "const D=require('better-sqlite3');console.log(new D('/data/kosh.db').prepare('select count(*) n from users').get().n)"; }
export TAG=$good IMAGE=$reg PUBLIC_ORIGIN=https://kosh.test

say "The gate refuses anything but a deploy"
for try in 'bash' "deploy $good; id" 'deploy main'; do SSH_ORIGINAL_COMMAND=$try ./gate.sh </dev/null 2>/dev/null && fail "ran: $try"; done
say "First deploy, through the gate"
SSH_ORIGINAL_COMMAND="deploy $good" ./gate.sh </dev/null
curl -fs localhost:18090/ | grep -q '<title>Kosh' || fail "no website"
curl -fs localhost:18090/ready >/dev/null || fail "not ready"
echo 'mango tractor seven' | docker compose -p kosh -f docker-compose.prod.yml exec -T kosh node cli.mjs create-admin a@kosh.test A
sleep 3; docker stats --no-stream --format 'memory: {{.MemUsage}}' "$(docker compose -p kosh ps -q kosh)"

say "Second deploy takes a backup that the server can't open but the owner can"
./deploy.sh "$next" </dev/null
backup=$(find backups/daily -name '*.gpg' | head -1); [ -n "$backup" ] || fail "no backup"
gpg --batch --quiet --homedir .gnupg --decrypt "$backup" >/dev/null 2>&1 && fail "the server could open its own backup"
gpg --batch --quiet --decrypt "$backup" > "$box/plain.db"

say "A broken release goes back by itself"
./deploy.sh "$bad" </dev/null >"$box/log" 2>&1 && fail "accepted a broken release"
[ "$(cat .release)" = "$next" ] || fail "wrong release recorded"
export TAG=$next; curl -fs localhost:18090/ready >/dev/null || fail "old version isn't back"
[ "$(users)" = 1 ] || fail "data lost in rollback"

say "Restore brings the data back"
docker compose -p kosh exec -T kosh node -e "new (require('better-sqlite3'))('/data/kosh.db').exec('delete from users')"
[ "$(users)" = 0 ] || fail "test setup"
./restore.sh < "$box/plain.db"
[ "$(users)" = 1 ] || fail "restore lost the user"
echo rubbish | ./restore.sh && fail "restored rubbish"
[ "$(users)" = 1 ] || fail "a bad restore changed the data"
say "All good"
