#!/usr/bin/env bash
# Puts the current main branch live: runs the tests, moves the "live" branch, and waits until the server shows the new version.
#   bash deploy/go-live.sh          Needs Node 24. Set NODE to use a particular one.
set -euo pipefail
cd "$(dirname "$0")/.."; NODE=${NODE:-node}; SITE=${SITE:-https://spacecity.philtownsend.net}
[ "$(git branch --show-current)" = main ] || { echo "Switch to main first." >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "There are changes that are not committed." >&2; exit 1; }
"$NODE" --test test/sim.test.js test/engine.test.js & A=$!; "$NODE" --test server/test.js & B=$!; OK=1; wait $A || OK=; wait $B || OK=
[ "$OK" ] || { echo "Tests failed. Nothing went live." >&2; exit 1; }
git push origin main; git push origin main:live
SHA=$(git rev-parse HEAD); echo "Pushed ${SHA:0:12}. The server picks it up within about a minute."
for _ in $(seq 18); do sleep 10; if curl -fsS -m 8 "$SITE/healthz" 2>/dev/null | grep -q "$SHA"; then echo "Live at $SITE"; exit 0; fi; done
echo "Pushed, but $SITE does not show ${SHA:0:12} yet. If the site can be reached from here, look on the server: journalctl -u spacecity-update -n 30" >&2; exit 1
