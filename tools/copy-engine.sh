#!/usr/bin/env bash
# Copies the shared engine (js/engine and server) into another game's repository, and notes which version it is in a file named ENGINE.
#   bash tools/copy-engine.sh ../castlecity1024            replaces that game's copy with the one committed here
#   bash tools/copy-engine.sh --check ../castlecity1024    only says whether that game's copy was changed since it was made
# The engine is changed here and nowhere else, so an edited copy is never overwritten: bring the edit here first.
set -euo pipefail
CHECK=; [ "${1:-}" = --check ] && { CHECK=1; shift; }
[ -d "${1:-}/.git" ] || [ -f "${1:-}/.git" ] || { echo "Usage: bash tools/copy-engine.sh [--check] FOLDER, where FOLDER is the other game's repository" >&2; exit 1; }
TO=$(cd "$1" && pwd); cd "$(dirname "$0")/.."; [ "$TO" != "$PWD" ] || { echo "That is this repository." >&2; exit 1; }
PARTS=(js/engine server); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

if [ -f "$TO/ENGINE" ]; then
  WAS=$(head -1 "$TO/ENGINE"); git cat-file -e "$WAS^{commit}" 2>/dev/null || { echo "The copy came from ${WAS:0:12}, which is not in this repository. Run git fetch." >&2; exit 1; }
  mkdir "$T/was"; git archive "$WAS" "${PARTS[@]}" | tar -x -C "$T/was"
  for p in "${PARTS[@]}"; do diff -rq -x '*.db*' "$T/was/$p" "$TO/$p" || { echo "The copy was edited since it was made. Bring those changes here first." >&2; exit 1; }; done
  [ -z "$CHECK" ] || { echo "The copy matches ${WAS:0:12}."; exit 0; }
elif [ -n "$CHECK" ]; then echo "There is no copy there yet." >&2; exit 1
else for p in "${PARTS[@]}"; do [ ! -e "$TO/$p" ] || { echo "$TO/$p is already there, but it did not come from here." >&2; exit 1; }; done; fi

[ -z "$(git status --porcelain -- "${PARTS[@]}")" ] || { echo "The engine has changes here that are not committed." >&2; exit 1; }
mkdir "$T/new"; git archive HEAD "${PARTS[@]}" | tar -x -C "$T/new"
for p in "${PARTS[@]}"; do rm -rf "${TO:?}/$p"; mkdir -p "$(dirname "$TO/$p")"; cp -r "$T/new/$p" "$TO/$p"; done
git rev-parse HEAD > "$TO/ENGINE"; echo "Copied engine $(git rev-parse --short=12 HEAD) to $TO. Run that game's tests before it goes live."
