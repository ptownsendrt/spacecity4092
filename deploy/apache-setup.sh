#!/usr/bin/env bash
# Lets Apache pass visitors to the game. Run as root after install.sh: bash deploy/apache-setup.sh
# It adds two files of its own, spacecity.conf and spacecity-second.conf, and leaves every other site's files alone.
# If the new files do not pass Apache's own check, they are taken out again and the other sites carry on.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); CONF=/etc/httpd/conf.d
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }
[ -f /etc/spacecity.env ] || { echo "Install the game first: bash deploy/install.sh" >&2; exit 1; }
PORT=$(sed -n 's/^PORT=//p' /etc/spacecity.env | tail -1); PORT=${PORT:-4092}

# another web server on the public ports would clash with Apache
OTHER=$(ss -Hltnp '( sport = :80 or sport = :443 )' | grep -v '"httpd"' || true)
[ -z "$OTHER" ] || { printf 'Another web server already uses port 80 or 443, so nothing was changed:\n%s\n' "$OTHER" >&2; exit 1; }

# install only what is missing, so that nothing in use gets a new version
MISSING=(); for p in httpd mod_ssl; do rpm -q "$p" >/dev/null || MISSING+=("$p"); done
[ ${#MISSING[@]} = 0 ] || dnf install -y "${MISSING[@]}"
if systemctl is-active --quiet httpd && ! apachectl configtest 2>/dev/null; then echo "Apache's present settings already have an error, so nothing was changed. See: apachectl configtest" >&2; exit 1; fi

T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; cp -p "$CONF"/spacecity*.conf "$T/" 2>/dev/null || true
undo() { rm -f "$CONF"/spacecity*.conf; cp -p "$T"/*.conf "$CONF/" 2>/dev/null || true; echo "Apache did not accept the new files, so they were taken out again. The other sites are as they were." >&2; exit 1; }
for pair in apache.conf:spacecity.conf apache-second.conf:spacecity-second.conf; do
  if [ ! -f "$CONF/${pair#*:}" ]; then install -m 644 "$HERE/${pair%%:*}" "$CONF/${pair#*:}"; fi      # keep what certbot added
done
sed -i "s#http://127\.0\.0\.1:[0-9]*/#http://127.0.0.1:$PORT/#" "$CONF"/spacecity*.conf
if command -v restorecon >/dev/null; then restorecon "$CONF"/spacecity*.conf; fi
# AlmaLinux stops Apache from reaching local services until this is on
if command -v getsebool >/dev/null && [ "$(getsebool httpd_can_network_connect 2>/dev/null | awk '{print $3}')" = off ]; then setsebool -P httpd_can_network_connect 1; fi

if systemctl is-active --quiet httpd; then apachectl configtest || undo; systemctl reload httpd; else systemctl start httpd || undo; fi
systemctl enable httpd 2>/dev/null
echo "Apache now passes visitors to the game on port $PORT."
