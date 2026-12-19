#!/bin/bash
# Einrichtung auf einem frischen Ubuntu-Server (22.04/24.04), als root ausführen:
#   curl -fsSL https://raw.githubusercontent.com/zc4hzkh6tb-lab/Floating-Finish-WEB-APP/main/deploy/setup.sh | bash
# Fragt Domain und Admin-Zugang ab, erzeugt alle Geheimnisse selbst und startet die Software.
# Verändert nichts außerhalb von /opt/floating-finish (installiert höchstens Docker, nach Rückfrage).
set -euo pipefail
DIR=/opt/floating-finish
REPO=https://github.com/zc4hzkh6tb-lab/Floating-Finish-WEB-APP.git
# Ohne Rückfragen möglich: DOMAIN=… NONINTERACTIVE=1 (Admin kommt dann aus den übernommenen Daten)
[ -z "${NONINTERACTIVE:-}" ] && exec </dev/tty   # Eingaben auch bei "curl | bash"

echo "== 1/5 Voraussetzungen prüfen (bestehende Programme, Firewall und Updates bleiben unverändert)"
for c in git curl openssl; do command -v $c >/dev/null || { echo "Bitte zuerst installieren: $c"; exit 1; }; done
if ! command -v docker >/dev/null; then
  if [ -z "${NONINTERACTIVE:-}" ]; then read -rp "Docker ist nicht installiert. Jetzt installieren? (ja/nein) " a; [ "$a" = "ja" ] || exit 1; fi
  curl -fsSL https://get.docker.com | sh
fi
docker compose version >/dev/null || { echo "Docker Compose fehlt (Paket docker-compose-plugin)."; exit 1; }
if ss -tln | grep -qE ':(80|443) '; then
  echo "Hinweis: Port 80/443 ist schon belegt. Die Software wird dann nur intern auf Port ${APP_PORT:-3010} gestartet,"
  echo "und der vorhandene Webserver muss die Domain dorthin weiterleiten (siehe deploy/ANLEITUNG.md)."
  BEHIND_PROXY=1
  APP_PORT=${APP_PORT:-3010}; while ss -tln | grep -q ":$APP_PORT "; do APP_PORT=$((APP_PORT+1)); done
fi

echo "== 2/5 Programm holen"
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull -q; else git clone -q "$REPO" "$DIR"; fi
cd "$DIR"; mkdir -p deploy/backups

if [ ! -f .env ]; then
  echo "== 3/5 Einstellungen"
  IP=$(curl -fsS4 https://api.ipify.org || hostname -I | awk '{print $1}')
  if [ -z "${NONINTERACTIVE:-}" ]; then
    read -rp "Domain (leer lassen = ${IP//./-}.sslip.io ohne eigene Domain): " IN; DOMAIN=${IN:-${DOMAIN:-}}
    read -rp "Benutzername für den ersten Admin (leer lassen, wenn Daten aus Supabase übernommen werden): " ADMIN_USER
    if [ -n "$ADMIN_USER" ]; then
      while true; do
        read -rsp "Passwort für den ersten Admin (mind. 10 Zeichen): " P1; echo
        read -rsp "Passwort wiederholen: " P2; echo
        [ "$P1" = "$P2" ] && [ ${#P1} -ge 10 ] && break; echo "Passwörter ungleich oder zu kurz, bitte nochmal."
      done
    fi
  fi
  DOMAIN=${DOMAIN:-${IP//./-}.sslip.io}; ADMIN_USER=${ADMIN_USER:-}; P1=${P1:-}
  rnd() { openssl rand -hex 32; }
  VAPID=$(docker run --rm node:22-alpine npx -y web-push@3.6.7 generate-vapid-keys --json)
  VPUB=$(echo "$VAPID" | sed -E 's/.*"publicKey":"([^"]+)".*/\1/'); VPRIV=$(echo "$VAPID" | sed -E 's/.*"privateKey":"([^"]+)".*/\1/')
  umask 077
  cat > .env <<ENV
DOMAIN=$DOMAIN
POSTGRES_PASSWORD=$(rnd)
AUTH_SECRET=$(rnd)
CRON_SECRET=$(rnd)
BACKOFFICE_USER=$ADMIN_USER
BACKOFFICE_PASSWORD=$P1
NEXT_PUBLIC_VAPID_PUBLIC_KEY=$VPUB
VAPID_PUBLIC_KEY=$VPUB
VAPID_PRIVATE_KEY=$VPRIV
VAPID_SUBJECT=https://$DOMAIN
# E-Mail-Versand (optional, später eintragen und "docker compose up -d" ausführen):
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM=
ENV
  if [ "${BEHIND_PROXY:-}" = 1 ]; then printf 'COMPOSE_FILE=docker-compose.yml:deploy/compose.behind-proxy.yml\nAPP_PORT=%s\n' "$APP_PORT" >> .env; fi
  echo ".env angelegt (nur für root lesbar)."
else
  echo "== 3/5 .env existiert schon, bleibt unverändert"
fi

echo "== 4/5 Datenbank starten"
docker compose up -d db
if [ -n "${SUPABASE_URL:-}" ]; then bash deploy/import-supabase.sh; fi
[ -n "${ONLY_DB:-}" ] && { echo "Datenbank läuft. Jetzt Daten übernehmen: bash deploy/import-supabase.sh"; exit 0; }

echo "== 5/5 Software bauen und starten (dauert beim ersten Mal ein paar Minuten)"
docker compose up -d --build
DOMAIN=$(grep ^DOMAIN= .env | cut -d= -f2)
echo
echo "Fertig. Die Software ist gleich erreichbar unter: https://$DOMAIN"
echo "Backoffice: https://$DOMAIN/backoffice  ·  Team-App: https://$DOMAIN/app"
if grep -q ^APP_PORT= .env && systemctl is-active -q nginx; then bash deploy/nginx-site.sh
elif grep -q ^APP_PORT= .env; then echo "WICHTIG: Port 80/443 gehört einem anderen Webserver. Der muss $DOMAIN an http://127.0.0.1:$(grep ^APP_PORT= .env | cut -d= -f2) weiterleiten (Beispiel in deploy/ANLEITUNG.md)."; fi
