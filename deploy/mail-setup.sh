#!/usr/bin/env bash
# Sets up Postfix to send the game's sign-in links, and only to send: it accepts mail from this machine alone.
# Run as root after install.sh: bash deploy/mail-setup.sh
set -euo pipefail
ENV=/etc/spacecity.env; KEY=/etc/spacecity-dkim.pem
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }
[ -f "$ENV" ] || { echo "Install the game first: bash deploy/install.sh" >&2; exit 1; }
for c in postfix postconf openssl; do command -v "$c" >/dev/null || { echo "Missing $c. Run: dnf install -y postfix openssl" >&2; exit 1; }; done
HOST=$(sed -n 's#^BASE_URL=https://\([^/:]*\).*#\1#p' "$ENV" | tail -1); [ -n "$HOST" ] || { echo "BASE_URL is not set in $ENV" >&2; exit 1; }

# Postfix is shared by the whole server. If somebody set it up already, leave it alone.
CHANGED=$(rpm -V postfix 2>/dev/null || true)
if [ ! -f /etc/postfix/main.cf.before-spacecity ] && grep -qE '^..5.* /etc/postfix/main\.cf$' <<< "$CHANGED"; then
  echo "Postfix is already set up on this server, perhaps for another site, so nothing was changed. Its settings are:" >&2; postconf -n >&2; exit 1
fi
[ -f /etc/postfix/main.cf.before-spacecity ] || cp -p /etc/postfix/main.cf /etc/postfix/main.cf.before-spacecity
postconf -e "myhostname = $HOST" 'inet_interfaces = loopback-only' 'inet_protocols = ipv4' 'mynetworks = 127.0.0.0/8' \
  'mydestination = $myhostname, localhost' 'smtp_tls_security_level = may' 'maximal_queue_lifetime = 1h' 'bounce_queue_lifetime = 1h' \
  'local_recipient_maps =' 'luser_relay = root'
postfix check
systemctl enable postfix; systemctl restart postfix

if [ ! -f "$KEY" ]; then (umask 077; openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$KEY" 2>/dev/null); fi
chown root:spacecity "$KEY"; chmod 640 "$KEY"
if command -v restorecon >/dev/null; then restorecon "$KEY"; fi

put() { if grep -q "^$1=" "$ENV"; then sed -i "s#^$1=.*#$1=$2#" "$ENV"; else echo "$1=$2" >> "$ENV"; fi; }
put SMTP_URL 'smtp://127.0.0.1:25?ignoreTLS=true'
put MAIL_FROM "\"Spacecity 4092 <signin@$HOST>\""
put DKIM_KEY_FILE "$KEY"
systemctl restart spacecity

IP=$({ ip -4 route get 192.0.2.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p'; } || true); IP=${IP:-YOUR.SERVER.IP}
PUB=$(openssl pkey -in "$KEY" -pubout | grep -v -- ----- | tr -d '\n')
cat <<T

Postfix is ready. Mail services will trust it once these records exist.

Where you manage your domain, add three TXT records:

  Name:  $HOST
  Value: v=spf1 ip4:$IP -all

  Name:  game._domainkey.$HOST
  Value: v=DKIM1; k=rsa; p=$PUB

  Name:  _dmarc.$HOST
  Value: v=DMARC1; p=none

At your VPS provider, set the reverse DNS (PTR) of $IP to:

  $HOST

Check that $IP is the address your provider shows for this server. If it differs, use the provider's.
T
