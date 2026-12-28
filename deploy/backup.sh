#!/bin/sh
# Sicherung von Datenbank und Kundendateien nach deploy/backups/ (läuft im Container „cron“).
#   /backup.sh                  jetzt sichern (nachts um 3:00 und vor jedem Update)
#   /backup.sh --wenn-gewuenscht  nur, wenn im Backoffice „Jetzt sichern“ gedrückt wurde
# Datenbank: 14 Tage jeder Stand, danach nur die Nacht auf Sonntag, nach 8 Wochen gelöscht.
# Dateien:   dateien/ ist der aktuelle Bestand, Gelöschtes bleibt 30 Tage in dateien-geloescht/.
# Das Ergebnis steht in status.json, die Backoffice-Seite „Datensicherung“ zeigt es an.
set -eu
umask 077
B=/backups
U=/uploads
KEEP_FREE_MB=${KEEP_FREE_MB:-10000} # so viel bleibt für Updates und neue Uploads frei

if [ "${1:-}" = "--wenn-gewuenscht" ]; then
  [ -n "$(psql -h db -U ff -d floatingfinish -Atqc "delete from \"Setting\" where key = 'sicherung.angefordert' returning key" 2>/dev/null)" ] || exit 0
fi

# Nie zwei Sicherungen gleichzeitig: die zweite wartet, bis die erste fertig ist
exec 9>"$B/.lock"
flock 9

free_mb() { df -Pm "$B" | awk 'NR==2{print $4}'; }
finish() { # ok fehlertext
  printf '{"at":"%s","ok":%s,"error":"%s","usedKb":%s,"freeMb":%s}\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "$(du -sk "$B" | cut -f1)" "$(free_mb)" > "$B/status.json.neu"
  mv "$B/status.json.neu" "$B/status.json"
}
die() { finish false "$1"; echo "FEHLER: $1" >&2; exit 1; }

# 1. Datenbank. Erst wenn der Dump nachweislich vollständig ist, bekommt er seinen endgültigen Namen.
new="ff-$(date +%Y-%m-%d_%H%M).sql.gz"
pg_dump -h db -U ff -d floatingfinish --no-owner --compress=gzip:6 -f "$B/datenbank.teil" || die "Die Datenbank konnte nicht gesichert werden."
gunzip -c "$B/datenbank.teil" | tail -n 20 | grep -q "PostgreSQL database dump complete" || die "Die Sicherung der Datenbank ist unvollständig."
mv "$B/datenbank.teil" "$B/$new"

# 2. Alte Stände löschen
today=$(date +%s)
for f in "${B:?}"/ff-*.sql.gz; do
  d=$(basename "$f" | cut -c4-13)
  t=$(date -d "$d" +%s 2>/dev/null) || continue
  age=$(( (today - t) / 86400 ))
  if [ "$age" -gt 56 ]; then rm -f "${f:?}"
  elif [ "$age" -gt 14 ]; then
    case "$(date -d "$d" +%u)$(basename "$f")" in 7*_03*) ;; *) rm -f "${f:?}" ;; esac
  fi
done
find /backups -maxdepth 1 -name 'vor-restore-*.sql.gz' -mtime +56 -delete

# 3. Kundendateien: Neues und Geändertes kopieren, Gelöschtes beiseitelegen
if [ -d "$U" ]; then
  mkdir -p "$B/dateien" "$B/dateien-geloescht"
  list=/tmp/backup-dateien
  (cd "$U" && find . -type f) > "$list"
  if [ ! -s "$list" ] && [ "$(find "$B/dateien" -type f | wc -l)" -gt 3 ]; then
    die "Der Ordner mit den Kundendateien ist leer. Die vorhandene Kopie bleibt unverändert."
  fi
  while read -r f; do
    src="$U/$f"; dst="$B/dateien/$f"
    size=$(stat -c %s "$src" 2>/dev/null) || continue # inzwischen gelöscht
    if [ ! -f "$dst" ] || [ "$src" -nt "$dst" ] || [ "$size" != "$(stat -c %s "$dst")" ]; then
      [ $(( $(free_mb) - size / 1048576 )) -ge "$KEEP_FREE_MB" ] || die "Zu wenig Speicherplatz für die Kundendateien. Die Datenbank ist gesichert."
      mkdir -p "$(dirname "$dst")"
      { cp -p "$src" "$B/datei.teil" && mv "$B/datei.teil" "$dst"; } || die "Eine Kundendatei konnte nicht gesichert werden. Die Datenbank ist gesichert."
    fi
  done < "$list"
  (cd "$B/dateien" && find . -type f) > "$list"
  while read -r f; do
    [ -f "$U/$f" ] && continue
    mkdir -p "$(dirname "$B/dateien-geloescht/$f")"
    mv "$B/dateien/$f" "$B/dateien-geloescht/$f"
    touch "$B/dateien-geloescht/$f" # ab jetzt zählen die 30 Tage
  done < "$list"
  find /backups/dateien-geloescht -type f -mtime +30 -delete
  find /backups/dateien /backups/dateien-geloescht -mindepth 1 -type d -empty -delete
fi

finish true ""
echo "Backup $B/$new"
