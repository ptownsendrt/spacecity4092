#!/usr/bin/env bash
# Turns on automatic updates from GitHub. Run as root, once, after install.sh:
#   bash deploy/auto-update/setup.sh OWNER/REPOSITORY
# The server only ever asks GitHub for the code. Nothing connects in to the server, and GitHub holds no password for it.
set -euo pipefail
STATE=/var/lib/spacecity-update; HERE=$(cd "$(dirname "$0")" && pwd); NAME=${1:-}
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }
[[ "$NAME" =~ ^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$ ]] || { echo "Usage: bash deploy/auto-update/setup.sh OWNER/REPOSITORY" >&2; exit 1; }
[ -d /opt/spacecity/app ] || { echo "Install the game first: bash deploy/install.sh" >&2; exit 1; }
for c in git ssh ssh-keygen runuser flock; do command -v "$c" >/dev/null || { echo "Missing $c. Run: dnf install -y git openssh-clients util-linux" >&2; exit 1; }; done

install -d -m 700 "$STATE"
[ -f "$STATE/key" ] || ssh-keygen -q -t ed25519 -N '' -C "spacecity server" -f "$STATE/key"
# GitHub's published key, so that the server cannot be fooled by an impostor
echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' > "$STATE/known_hosts"
echo "git@github.com:$NAME.git" > "$STATE/repo"

cat <<T

Give this server permission to read the code:

  1. Open https://github.com/$NAME/settings/keys/new
  2. Title: spacecity server
  3. Key: paste this whole line

$(cat "$STATE/key.pub")

  4. Leave "Allow write access" off, and press "Add key".

T
export GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND="ssh -i $STATE/key -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$STATE/known_hosts"
until read -rp "Press Enter when the key is added. " _ && git ls-remote -q "git@github.com:$NAME.git" >/dev/null; do echo "GitHub did not let the server in yet. Check the key and the repository name."; done

install -m 755 "$HERE/spacecity-update" /usr/local/sbin/spacecity-update
install -m 644 "$HERE/spacecity-update.service" "$HERE/spacecity-update.timer" /etc/systemd/system/
if command -v restorecon >/dev/null; then restorecon -R /usr/local/sbin/spacecity-update "$STATE" /etc/systemd/system/spacecity*; fi
systemctl daemon-reload
systemctl start spacecity-update || { echo "The first update did not work. Look at: journalctl -u spacecity-update -n 30" >&2; exit 1; }
systemctl enable --now spacecity-update.timer
echo "Automatic updates are on. This server now follows the live branch of $NAME."
