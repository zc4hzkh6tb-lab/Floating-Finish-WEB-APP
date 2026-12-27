#!/bin/bash
# Neueste Version holen und einspielen (Daten bleiben erhalten):  bash /opt/floating-finish/deploy/update.sh
# Die laufende Version bleibt online, bis die neue gebaut ist und in einem Probelauf antwortet.
# Klappt danach etwas nicht, kommt automatisch die alte Version zurück.
set -euo pipefail

MIN_FREE_MB=${MIN_FREE_MB:-6000}
PROBE=floating-finish-probe

say() { echo "$(date '+%T') $*"; }
# Antwortet die App im Container mit Buchungsseite und Anmeldung? (bis zu 2 Minuten warten)
healthy() {
  for _ in $(seq 1 "${TRIES:-40}"); do
    docker exec "$1" node -e 'Promise.all(["/buchen","/login"].map(p=>fetch("http://127.0.0.1:3000"+p,{signal:AbortSignal.timeout(8000)}).then(r=>{if(r.status!==200)throw 0}))).catch(()=>process.exit(1))' 2>/dev/null && return 0
    [ "$(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" = true ] || [ "${2:-}" = wait ] || return 1
    sleep 3
  done
  return 1
}
drop_probe() { docker rm -f "$PROBE" >/dev/null 2>&1 || true; }
# Fehlgeschlagene Version merken, damit das Auto-Update sie nicht alle 5 Minuten neu versucht
fail() {
  drop_probe
  # Auch der Image-Name zeigt wieder auf die alte Version, falls jemand von Hand neu startet
  if docker image inspect "$image:previous" >/dev/null 2>&1; then docker tag "$image:previous" "$image"; fi
  git rev-parse HEAD > .failed
  say "FEHLER: $* Stand $(git rev-parse --short HEAD) wird nicht noch einmal automatisch versucht."
  exit 1
}

# Als Funktion, weil git pull dieses Skript während des Laufs ersetzen kann
main() {
  cd "$(dirname "$0")/.."
  free=$(df -Pm . | awk 'NR==2{print $4}')
  [ "$free" -ge "$MIN_FREE_MB" ] || { say "Abgebrochen: nur noch $free MB frei, nötig sind $MIN_FREE_MB MB. Die laufende Version bleibt online."; exit 1; }
  docker compose exec -T cron /bin/sh /backup.sh || { say "Backup fehlgeschlagen, Update abgebrochen."; exit 1; }
  git pull -q --ff-only
  trap drop_probe EXIT

  # Laufende Version sichern
  image="$(docker compose config --format json | grep -m1 '^  "name"' | cut -d'"' -f4)-app"
  old=$(docker compose ps -q app)
  older=$(docker image inspect -f '{{.Id}}' "$image:previous" 2>/dev/null || true)
  if [ -n "$old" ]; then docker tag "$(docker inspect -f '{{.Image}}' "$old")" "$image:previous"; fi

  say "Neue Version bauen"
  docker compose build app || fail "Bauen fehlgeschlagen, die alte Version läuft weiter."

  say "Probelauf"
  drop_probe
  docker compose run -d --no-deps --name "$PROBE" app >/dev/null || fail "Probelauf startet nicht, die alte Version läuft weiter."
  if ! healthy "$PROBE"; then docker logs --tail 40 "$PROBE" 2>&1 || true; fail "Probelauf antwortet nicht, die alte Version läuft weiter."; fi
  drop_probe

  say "Umschalten"
  if ! docker compose up -d || ! healthy "$(docker compose ps -q app)" wait; then
    docker compose logs --tail 40 app || true
    if docker image inspect "$image:previous" >/dev/null 2>&1; then
      say "Neue Version antwortet nicht, zurück zur alten"
      docker tag "$image:previous" "$image"
      SKIP_MIGRATE=1 docker compose up -d --no-build --force-recreate app
      healthy "$(docker compose ps -q app)" wait && fail "Umschalten fehlgeschlagen, die alte Version läuft wieder."
    fi
    fail "Umschalten fehlgeschlagen, die Seite antwortet nicht. Bitte von Hand prüfen."
  fi
  git rev-parse HEAD > .deployed; rm -f .failed
  # Nur unser eigenes, nicht mehr gebrauchtes Image entfernen
  if [ -n "$older" ] && [ "$older" != "$(docker image inspect -f '{{.Id}}' "$image:previous" 2>/dev/null)" ]; then docker rmi "$older" >/dev/null 2>&1 || true; fi
  say "Aktualisiert auf $(git rev-parse --short HEAD)."
}
main "$@"; exit
