#!/bin/bash
# Ersten Admin-Zugang festlegen (nur nötig bei leerem Start ohne übernommene Daten).
# Aufruf vom Mac:  ssh -t root@SERVER 'bash /opt/floating-finish/deploy/set-admin.sh'
set -euo pipefail
cd "$(dirname "$0")/.."
read -rp "Benutzername für den Admin: " U </dev/tty
while true; do
  read -rsp "Passwort (mind. 10 Zeichen, unsichtbar): " P1 </dev/tty; echo
  read -rsp "Passwort wiederholen: " P2 </dev/tty; echo
  [ "$P1" = "$P2" ] && [ ${#P1} -ge 10 ] && break; echo "Ungleich oder zu kurz, bitte nochmal."
done
sed -i '/^BACKOFFICE_USER=/d;/^BACKOFFICE_PASSWORD=/d' .env
printf 'BACKOFFICE_USER=%s\nBACKOFFICE_PASSWORD=%s\n' "$U" "$P1" >> .env
echo "Gespeichert. Beim ersten Login mit diesem Zugang wird der Admin angelegt."
docker compose ps app >/dev/null 2>&1 && docker compose up -d app >/dev/null 2>&1 || true
