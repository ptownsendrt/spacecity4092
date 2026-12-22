#!/usr/bin/env bash
# Installs or updates Spacecity 4092 on AlmaLinux. Run as root from the unpacked folder: bash deploy/install.sh
# It adds one user (spacecity), /opt/spacecity, /var/lib/spacecity, /etc/spacecity.env and three systemd units.
# It does not touch your web server, firewall, other services, or any Node.js you already have.
set -euo pipefail
NODE_LINE=latest-v24.x
HERE=$(cd "$(dirname "$0")/.." && pwd)
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }
for f in index.html js/sim.js server/server.js server/node_modules/nodemailer/package.json; do [ -f "$HERE/$f" ] || { echo "Missing $f. Unpack the whole archive first." >&2; exit 1; }; done
for c in curl tar xz sha256sum systemctl ss flock; do command -v "$c" >/dev/null || { echo "Missing the $c command." >&2; exit 1; }; done

if [ ! -f /etc/spacecity.env ]; then install -m 600 "$HERE/deploy/spacecity.env.example" /etc/spacecity.env; fi
exec 9>/run/lock/spacecity-install.lock; flock 9        # never at the same moment as an automatic update
PORT=$(sed -n 's/^PORT=//p' /etc/spacecity.env | tail -1); PORT=${PORT:-4092}
if ! systemctl is-active --quiet spacecity && [ -n "$(ss -Hltn "sport = :$PORT")" ]; then echo "Port $PORT is already used by another service. Choose another PORT in /etc/spacecity.env and run this again." >&2; exit 1; fi

id spacecity >/dev/null 2>&1 || useradd --system --home-dir /var/lib/spacecity --no-create-home --shell /sbin/nologin spacecity
install -d -m 755 /opt/spacecity

# the game's own copy of Node.js, checked against the published checksums
if [ ! -x /opt/spacecity/node/bin/node ] || [ "${1:-}" = --update-node ]; then
  case "$(uname -m)" in x86_64) A=x64;; aarch64) A=arm64;; *) echo "No Node.js build for $(uname -m)." >&2; exit 1;; esac
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  curl -fsSL "https://nodejs.org/dist/$NODE_LINE/SHASUMS256.txt" -o "$T/sums"
  LINE=$(grep -E "  node-v24[0-9.]*-linux-$A\.tar\.xz$" "$T/sums"); F=${LINE##* }
  curl -fsSL "https://nodejs.org/dist/$NODE_LINE/$F" -o "$T/$F"
  (cd "$T" && echo "$LINE" | sha256sum -c -)
  mkdir "$T/node"; tar -xJf "$T/$F" -C "$T/node" --strip-components=1 --no-same-owner
  rm -rf /opt/spacecity/node.new; cp -r "$T/node" /opt/spacecity/node.new
  rm -rf /opt/spacecity/node; mv /opt/spacecity/node.new /opt/spacecity/node
fi

# keep a copy of the saves before replacing the game
if [ -f /var/lib/spacecity/spacecity.db ] && [ -f /etc/systemd/system/spacecity-backup.service ]; then systemctl start spacecity-backup; fi

rm -rf /opt/spacecity/app.new; install -d -m 755 /opt/spacecity/app.new
cp -r "$HERE/index.html" "$HERE/style.css" "$HERE/js" "$HERE/server" "$HERE/deploy" /opt/spacecity/app.new/
if [ -f "$HERE/version.txt" ]; then cp "$HERE/version.txt" /opt/spacecity/app.new/; fi
chown -R root:root /opt/spacecity; chmod -R u=rwX,go=rX /opt/spacecity
rm -rf /opt/spacecity/app.old; if [ -d /opt/spacecity/app ]; then mv /opt/spacecity/app /opt/spacecity/app.old; fi
mv /opt/spacecity/app.new /opt/spacecity/app
install -m 644 "$HERE"/deploy/*.service "$HERE"/deploy/*.timer /etc/systemd/system/
if command -v restorecon >/dev/null; then restorecon -R /opt/spacecity /etc/spacecity.env /etc/systemd/system/spacecity*; fi
systemctl daemon-reload

systemctl enable --now spacecity-backup.timer; systemctl enable spacecity; systemctl restart spacecity
for _ in 1 2 3 4 5 6 7 8 9 10; do sleep 1; if curl -fsS "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1; then echo "Spacecity 4092 is running on port $PORT."; exit 0; fi; done
echo "It did not start. Look at: journalctl -u spacecity -n 50" >&2; exit 1
