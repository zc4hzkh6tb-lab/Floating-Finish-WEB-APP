#!/bin/sh
# Beim Start: Datenbank-Migrationen und Grunddaten (idempotent), dann App starten.
set -e
if [ -z "${SKIP_MIGRATE:-}" ]; then
  npx prisma migrate deploy
  npx prisma db seed || echo "Seed übersprungen"
fi
exec npx next start -p "${PORT:-3000}"
