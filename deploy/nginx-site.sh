#!/bin/bash
# Wenn nginx schon Port 80 belegt: eigene Site-Datei NUR für unsere Domain anlegen (andere Sites bleiben unberührt),
# Konfiguration prüfen, sanft neu laden (laufende Verbindungen bleiben), dann HTTPS-Zertifikat per certbot nur für diese Domain.
set -euo pipefail
cd "$(dirname "$0")/.."
DOMAIN=$(grep ^DOMAIN= .env | cut -d= -f2); PORT=$(grep ^APP_PORT= .env | cut -d= -f2)
F=/etc/nginx/sites-available/floating-finish
cat > "$F" <<NGX
# Floating Finish (angelegt von /opt/floating-finish/deploy/nginx-site.sh)
server {
    listen 80;
    server_name $DOMAIN;
    client_max_body_size 20m;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 120s;
    }
}
NGX
ln -sf "$F" /etc/nginx/sites-enabled/floating-finish
if ! nginx -t 2>/tmp/ff-nginx-test; then
  rm -f /etc/nginx/sites-enabled/floating-finish; cat /tmp/ff-nginx-test; echo "nginx-Test fehlgeschlagen, eigene Datei wieder entfernt, nichts geändert."; exit 1
fi
systemctl reload nginx
command -v certbot >/dev/null || { apt-get install -y -qq certbot python3-certbot-nginx; }
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect
echo "nginx-Site für https://$DOMAIN eingerichtet."
