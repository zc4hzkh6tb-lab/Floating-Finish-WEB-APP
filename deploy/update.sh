#!/bin/bash
# Neueste Version holen und neu starten (Daten bleiben erhalten):  bash /opt/floating-finish/deploy/update.sh
set -e
cd "$(dirname "$0")/.."
docker compose exec -T cron /bin/sh /backup.sh || { echo "Backup fehlgeschlagen, Update abgebrochen."; exit 1; }
git pull
docker compose up -d --build
docker image prune -f >/dev/null
git rev-parse HEAD > .deployed
echo "Aktualisiert."
