#!/bin/bash
# Automatisches Update (per /etc/cron.d/floating-finish alle 5 Minuten): nur wenn es auf GitHub main etwas Neues gibt.
# Einrichten:  bash deploy/auto-update.sh --install    Abschalten:  rm /etc/cron.d/floating-finish
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
if [ "${1:-}" = "--install" ]; then
  printf 'SHELL=/bin/bash\nPATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n*/5 * * * * root %s/deploy/auto-update.sh >> /var/log/floating-finish-update.log 2>&1\n' "$DIR" > /etc/cron.d/floating-finish
  chmod 644 /etc/cron.d/floating-finish
  echo "Automatisches Update eingerichtet (alle 5 Minuten). Protokoll: /var/log/floating-finish-update.log"
  exit 0
fi
exec 9>/tmp/floating-finish-update.lock
flock -n 9 || exit 0
cd "$DIR"
git fetch -q origin main
# erneut versuchen, bis eine Version erfolgreich läuft (.deployed schreibt update.sh erst nach Erfolg)
[ "$(cat .deployed 2>/dev/null)" = "$(git rev-parse origin/main)" ] && exit 0
# diese Version ist schon einmal gescheitert: auf eine neue warten (von Hand geht es weiter mit deploy/update.sh)
[ "$(cat .failed 2>/dev/null)" = "$(git rev-parse origin/main)" ] && exit 0
echo "== $(date '+%F %T') Update auf $(git rev-parse --short origin/main)"
bash deploy/update.sh
