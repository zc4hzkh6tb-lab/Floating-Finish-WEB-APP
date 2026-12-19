#!/bin/sh
# Komprimierter Datenbank-Dump nach deploy/backups/, ältere als 14 Tage werden gelöscht.
set -e
f="/backups/ff-$(date +%Y-%m-%d_%H%M).sql.gz"
pg_dump -h db -U ff -d floatingfinish --no-owner | gzip > "$f"
find /backups -name 'ff-*.sql.gz' -mtime +14 -delete
echo "Backup $f"
