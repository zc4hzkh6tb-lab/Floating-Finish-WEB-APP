#!/bin/sh
# Beim Start: Datenbank-Migrationen und Grunddaten (idempotent), dann App starten.
set -e
npx prisma migrate deploy
npx prisma db seed || echo "Seed übersprungen"
exec npx next start -p "${PORT:-3000}"
