# Putting Spacecity 4092 on your AlmaLinux server

The game will work at two addresses, with the same accounts and cities: `spacecity.philtownsend.net` and `spacecity.completeawesomeness.com`.

The game runs as one small service beside the others you add later. It has its own user, its own copy of Node.js and its own folder, and it listens only on this machine, on port 4092. Apache passes visitors to it. It is limited to 300 MB of memory and 60% of one processor core. In a test it used about 75 MB.

Everything it adds:

| Where | What |
|---|---|
| `/opt/spacecity` | the game and its copy of Node.js |
| `/var/lib/spacecity` | accounts and saved cities, with 14 nightly backups |
| `/etc/spacecity.env` | your settings and passwords, readable only by root |
| `/etc/spacecity-dkim.pem` | the key that signs the game's emails, if you do step 6 |
| `/var/lib/spacecity-update`, `/usr/local/sbin/spacecity-update` | automatic updates, if you do step 7 |
| `spacecity.service`, `spacecity-backup.service`, `spacecity-backup.timer` | the service and the nightly backup |

Run every command below as root.

## 1. Point both addresses at the server

Where you manage `philtownsend.net`, add an **A record** named `spacecity` with your server's IP address. Do the same where you manage `completeawesomeness.com`. If the server also has an IPv6 address, add an AAAA record beside each one. Do this first, because it can take a while to reach everyone.

## 2. Install the game

Copy `spacecity4092.tar.gz` to the server, then:

```
dnf install -y tar xz
tar -xzf spacecity4092.tar.gz
cd spacecity
bash deploy/install.sh
```

It ends with "Spacecity 4092 is running on port 4092". Visitors cannot reach it yet.

## 3. Install Apache

```
dnf install -y httpd mod_ssl epel-release
dnf install -y certbot python3-certbot-apache
cp deploy/apache.conf /etc/httpd/conf.d/spacecity.conf
cp deploy/apache-second.conf /etc/httpd/conf.d/spacecity-second.conf
setsebool -P httpd_can_network_connect 1
systemctl enable --now httpd
apachectl configtest
```

The `setsebool` line lets Apache pass visitors to the game, which AlmaLinux blocks by default.

If the server uses AlmaLinux's own firewall (`systemctl is-active firewalld` says "active"), open it for web visitors:

```
firewall-cmd --permanent --add-service=http --add-service=https
firewall-cmd --reload
```

Some VPS providers have a second firewall in their control panel. If yours does, allow ports 80 and 443 there too.

## 4. Turn on https

Once the addresses from step 1 work:

```
certbot --apache -d spacecity.philtownsend.net --redirect
certbot --apache -d spacecity.completeawesomeness.com --redirect
systemctl enable --now certbot-renew.timer
```

It asks for a contact email and sets everything up. Each address has its own certificate, so if one is not ready yet, run its line later. The last line renews the certificates by itself. Now open https://spacecity.philtownsend.net and https://spacecity.completeawesomeness.com and the game should be on both. Saving online starts working after step 5.

Players sign in once on each address and find the same cities. A city played without signing in stays in the browser, on the address where it was played.

## 5. Google sign-in

1. Open https://console.cloud.google.com and make a project.
2. Open **Google Auth Platform** and fill in the app name and contact email. For the audience, choose **External**.
3. Under **Clients**, create a client of type **Web application**. As authorized redirect URIs, add both of these, exactly: `https://spacecity.philtownsend.net/auth/google/back` and `https://spacecity.completeawesomeness.com/auth/google/back`
4. Put the client ID and client secret in `/etc/spacecity.env`, for example with `nano /etc/spacecity.env`, then run `systemctl restart spacecity`
5. Under **Branding**, check that `philtownsend.net` and `completeawesomeness.com` are both among the authorized domains.
6. Under **Audience**, press **Publish app**, so that anyone with a Google account can sign in.

The game asks Google only for the player's email address.

## 6. Email sign-in links with Postfix

You can skip this and add it at any time. Players then sign in with Google only.

First check that your VPS provider lets the server send email, because many block it on new servers:

```
timeout 8 bash -c '</dev/tcp/gmail-smtp-in.l.google.com/25' && echo open || echo blocked
```

If it says "blocked", ask the provider's support to open outgoing port 25. Then:

```
dnf install -y postfix openssl
bash deploy/mail-setup.sh
```

Postfix is set up only to send. It takes mail from programs on this server and nothing from outside, so there is no port to open.

The script then prints three TXT records to add where you manage `philtownsend.net`, and the reverse DNS name to set at your VPS provider. They all belong to `spacecity.philtownsend.net`, so email you use on `philtownsend.net` itself is not affected. Sign-in emails always come from that address, also for players on `spacecity.completeawesomeness.com`, so that one needs no email records. Some DNS providers show the name without the `.philtownsend.net` part. If yours limits a record to 255 characters, split the long `game._domainkey` value into two quoted parts.

When the records are in place, which can take an hour or more, send yourself a test:

```
/opt/spacecity/node/bin/node --env-file=/etc/spacecity.env /opt/spacecity/app/server/mailtest.js YOUR@EMAIL
```

- **It arrived:** in Gmail, open the message menu and choose **Show original**. SPF, DKIM and DMARC should all say PASS.
- **It went to spam:** mark it as not spam. A new server has no reputation yet, and this usually improves with time.
- **It never came:** `journalctl -u postfix -n 30` shows the reason the other side gave.

## 7. Automatic updates from GitHub

After this, new versions go live without any work on the server. It needs the game to be installed (step 2) and the code to be in its GitHub repository.

```
dnf install -y git openssh-clients
bash deploy/auto-update/setup.sh ptownsendrt/spacecity4092
```

The script prints a key and the GitHub page to paste it into. Add it there with "Allow write access" off, then press Enter.

From then on the server looks at the repository's `live` branch every minute. When there is a new version it checks the files, copies the saves, swaps the game and restarts it, which takes a second or two. If the new version does not start, the previous one comes back by itself. Players get the new version when they next load or refresh the page.

- **What happened with an update?** `journalctl -u spacecity-update -n 30`
- **Which version is live?** `curl -s http://127.0.0.1:4092/healthz`
- **Pause updates:** `systemctl disable --now spacecity-update.timer`. To resume: `systemctl enable --now spacecity-update.timer`

The server only asks GitHub for the code. GitHub has no password for your server, and your settings and players' saves never go to GitHub. Updates replace only the game's files. A change to the services or to Node.js still needs you, with one command (see below).

## Adding more sites and games later

Each one gets its own address and its own file in `/etc/httpd/conf.d/`, so none of them affects the others. For another game that runs as a service, copy `spacecity.conf` under a new name and change the `ServerName`, the port (4093, for example) and the log names. For ordinary web pages, use `DocumentRoot` in place of the two `ProxyPass` lines. Then run `apachectl configtest && systemctl reload httpd` and run certbot for the new address.

## Looking after it

- **Is it running?** `systemctl status spacecity`
- **What went wrong?** `journalctl -u spacecity -n 50`
- **Update the game:** automatic after step 7. Without step 7, unpack the new archive and run `bash deploy/install.sh` again. It backs up the saves first, and players keep their cities.
- **Apply a change to the services:** `bash /opt/spacecity/app/deploy/install.sh`
- **Update Node.js:** `bash /opt/spacecity/app/deploy/install.sh --update-node`. Do this every month or two for security fixes.
- **Backups** are in `/var/lib/spacecity/backups`, and the copies made before each automatic update are in `backups-before-updates` beside it. They are on the same machine, so copy them somewhere else now and then.
- **Go back to a backup** (use the file name you want):

```
systemctl stop spacecity
cd /var/lib/spacecity
rm -f spacecity.db-wal spacecity.db-shm
install -o spacecity -g spacecity -m 600 backups/spacecity-DATE.db spacecity.db
systemctl start spacecity
```

- **Remove it completely**, saves included:

```
systemctl disable --now spacecity-update.timer 2>/dev/null
systemctl disable --now spacecity spacecity-backup.timer
rm -rf /opt/spacecity /var/lib/spacecity /var/lib/spacecity-update /usr/local/sbin/spacecity-update /etc/spacecity.env /etc/spacecity-dkim.pem /etc/systemd/system/spacecity*
userdel spacecity
systemctl daemon-reload
```

Also delete every `spacecity*.conf` file in `/etc/httpd/conf.d/`, then run `systemctl reload httpd`
