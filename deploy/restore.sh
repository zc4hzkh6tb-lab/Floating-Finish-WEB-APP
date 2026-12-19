#!/bin/bash
# Backup zurückspielen:  bash deploy/restore.sh deploy/backups/ff-2026-12-20_0300.sql.gz
set -euo pipefail
cd "$(dirname "$0")/.."
F="${1:?Backup-Datei angeben}"
read -rp "Aktuelle Daten werden durch $F ersetzt. Fortfahren? (ja/nein) " a; [ "$a" = "ja" ] || exit 1
docker compose stop app
docker compose exec -T db psql -q -U ff -d floatingfinish -c "drop schema public cascade; create schema public;"
gunzip -c "$F" | docker compose exec -T db psql -q -U ff -d floatingfinish > /dev/null
docker compose up -d
echo "Wiederhergestellt."
