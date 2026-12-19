#!/bin/bash
# Übernimmt alle Daten aus Supabase in die Server-Datenbank. VOR dem ersten Start der App ausführen
# (oder: docker compose stop app; dann dieses Skript; dann docker compose up -d).
# Aufruf:  SUPABASE_URL='postgresql://…' bash deploy/import-supabase.sh
# Die URL steht in Vercel → Settings → Environment Variables → POSTGRES_URL_NON_POOLING.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -z "${SUPABASE_URL:-}" ]; then
  echo "Supabase-Verbindung einfügen (Vercel → Settings → Environment Variables → POSTGRES_URL_NON_POOLING → Wert kopieren)."
  read -rsp "Einfügen und Enter (Eingabe bleibt unsichtbar): " SUPABASE_URL </dev/tty; echo
fi
: "${SUPABASE_URL:?keine URL}"
URL="${SUPABASE_URL%%\?*}"   # Vercel-Parameter wie ?sslmode=… abschneiden
echo "Hole Daten aus Supabase …"
docker compose up -d db
docker compose stop app 2>/dev/null || true
mkdir -p deploy/backups
DUMP=deploy/backups/supabase-$(date +%Y-%m-%d_%H%M).sql
docker run --rm --network host -e PGSSLMODE="${PGSSLMODE:-require}" postgres:17-alpine pg_dump "$URL" --schema=public --no-owner --no-privileges --clean --if-exists > "$DUMP"
echo "Spiele Daten ein ($(du -h "$DUMP" | cut -f1)) …"
docker compose exec -T db psql -q -v ON_ERROR_STOP=0 -U ff -d floatingfinish < "$DUMP" > /dev/null
echo "Fertig. Kopie der Supabase-Daten liegt in $DUMP"
docker compose exec -T db psql -U ff -d floatingfinish -Atc 'select count(*) || ' Jobs, ' || (select count(*) from "User") || ' Nutzer' from "BookingRequest"' || true
echo "Jetzt starten mit: docker compose up -d --build"
