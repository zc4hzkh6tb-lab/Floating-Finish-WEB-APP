#!/bin/bash
# Sicherung zurückspielen, Datenbank und Kundendateien. Geht mit beiden Formen:
#   bash deploy/restore.sh deploy/backups/ff-2026-12-20_0300.sql.gz     Stand vom Server
#   bash deploy/restore.sh floating-finish-2026-12-20.zip               Download aus dem Backoffice (auch auf neuem Server)
# Der jetzige Stand wird vorher gesichert. Scheitert das Einspielen, bleibt die Datenbank unverändert.
set -euo pipefail
F=$(realpath "${1:?Backup-Datei angeben}")
cd "$(dirname "$0")/.."
TMP=$(mktemp -d); trap 'rm -rf "${TMP:?}"' EXIT
case "$F" in
  *.zip)
    echo "Archiv prüfen und auspacken …"
    python3 -I -m zipfile -t "$F" >/dev/null
    python3 -I -m zipfile -e "$F" "$TMP"
    SQL=$(ls "$TMP"/datenbank/ff-*.sql.gz) ;;
  *) SQL=$F ;;
esac
gunzip -c "$SQL" | tail -n 20 | grep "PostgreSQL database dump complete" >/dev/null || { echo "Die Sicherung ist unvollständig, nichts geändert."; exit 1; }
read -rp "Aktuelle Daten werden durch $(basename "$SQL") ersetzt. Fortfahren? (ja/nein) " a; [ "$a" = "ja" ] || exit 1

BEFORE="deploy/backups/vor-restore-$(date +%Y-%m-%d_%H%M%S).sql.gz"
echo "Jetzigen Stand sichern: $BEFORE"
(umask 077; docker compose exec -T db pg_dump -U ff -d floatingfinish --no-owner --compress=gzip:6 > "$BEFORE")

docker compose stop app
echo "Datenbank einspielen …"
# Alles in einem Schritt: bei einem Fehler gilt weiter der alte Stand
if ! { echo "set client_min_messages = warning; drop schema public cascade; create schema public authorization pg_database_owner;"; gunzip -c "$SQL"; } \
  | docker compose exec -T db psql -q -v ON_ERROR_STOP=1 -1 -U ff -d floatingfinish >/dev/null; then
  docker compose up -d; echo "FEHLER: Einspielen fehlgeschlagen, die bisherigen Daten sind unverändert."; exit 1
fi

echo "Fehlende Kundendateien zurückholen …"
docker compose exec -T db psql -U ff -d floatingfinish -Atc "select path from \"CustomerFile\" where path is not null and complete" > "$TMP/pfade"
[ -f "$TMP/dateien-liste.tsv" ] || : > "$TMP/dateien-liste.tsv"
docker compose run --rm --no-deps -T -v "$PWD/deploy/backups:/sicherung:ro" -v "$TMP:/zip:ro" --entrypoint bash app -c '
  fehlt=0; neu=0
  declare -A name
  while IFS=$(printf "\t") read -r p n; do [ -n "$p" ] && name[$p]=$n; done < /zip/dateien-liste.tsv
  while read -r p; do
    [ -f "/data/uploads/$p" ] && continue
    for q in "/zip/${name[$p]:-keine}" "/sicherung/dateien/$p" "/sicherung/dateien-geloescht/$p"; do
      if [ -f "$q" ]; then mkdir -p "/data/uploads/$(dirname "$p")"; cp "$q" "/data/uploads/$p"; neu=$((neu+1)); continue 2; fi
    done
    fehlt=$((fehlt+1))
  done < /zip/pfade
  echo "$neu Dateien zurückgeholt, $fehlt nicht in der Sicherung gefunden."'
docker compose up -d
echo "Wiederhergestellt."
