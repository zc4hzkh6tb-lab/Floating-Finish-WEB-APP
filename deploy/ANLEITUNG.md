# Floating Finish auf eigenem Server

Alles läuft in Docker im Ordner `/opt/floating-finish`: App, PostgreSQL-Datenbank, Caddy (HTTPS automatisch),
nächtliche Sicherung von Datenbank und Kundendateien und die tägliche Push-Erinnerung an Wiedervorlagen (7:00 Uhr).
Außerhalb dieses Ordners wird nichts verändert (höchstens Docker installiert, nach Rückfrage).

## Einrichten (einmalig, als root)

```bash
curl -fsSL https://raw.githubusercontent.com/zc4hzkh6tb-lab/Floating-Finish-WEB-APP/main/deploy/setup.sh | bash
```

Das Skript fragt nach Domain (leer = `IP.sslip.io`, funktioniert sofort mit HTTPS) und dem ersten Admin-Zugang.
Alle Geheimnisse (Datenbank-Passwort, AUTH_SECRET, CRON_SECRET, Push-Schlüssel) erzeugt es selbst in `.env`.

Mit Übernahme der Daten aus Supabase (URL aus Vercel → Environment Variables → `POSTGRES_URL_NON_POOLING`):

```bash
curl -fsSL https://raw.githubusercontent.com/zc4hzkh6tb-lab/Floating-Finish-WEB-APP/main/deploy/setup.sh | SUPABASE_URL='postgresql://…' bash
```

Eigene Domain: beim Domain-Anbieter einen A-Eintrag auf die Server-IP setzen, dann in `.env` `DOMAIN=` ändern und `docker compose up -d`.

## Läuft schon ein Webserver auf Port 80/443?

Dann startet das Skript kein eigenes Caddy, sondern die App nur lokal auf `127.0.0.1:APP_PORT` (steht in `.env`, Standard 3010).
Ist der vorhandene Webserver nginx, legt `deploy/nginx-site.sh` automatisch eine **eigene** Site-Datei nur für unsere Domain an
(andere Sites bleiben unberührt), prüft mit `nginx -t`, lädt sanft neu und holt das HTTPS-Zertifikat per certbot. Von Hand sähe das so aus:

```nginx
server {
  server_name app.example.de;
  client_max_body_size 20m;
  location / { proxy_pass http://127.0.0.1:3010; proxy_set_header Host $host; proxy_set_header X-Forwarded-Proto $scheme; }
}
```

## Alltag

| Was | Befehl (in `/opt/floating-finish`) |
|---|---|
| Neueste Version einspielen | `bash deploy/update.sh` |
| Automatisch alle 5 Min. aktualisieren | `bash deploy/auto-update.sh --install` (aus: `rm /etc/cron.d/floating-finish`) |
| Status | `docker compose ps` |
| Fehler ansehen | `docker compose logs --tail 100 app` |
| Backup sofort | `docker compose exec cron /bin/sh /backup.sh` |
| Backup zurückspielen | `bash deploy/restore.sh deploy/backups/ff-….sql.gz` oder mit der ZIP-Datei aus dem Backoffice |
| E-Mail einrichten | SMTP-Werte in `.env` eintragen, dann `docker compose up -d` |

## So läuft ein Update

1. Freien Speicher prüfen und Datenbank sichern. Klappt eins davon nicht, passiert nichts weiter.
2. Neue Version bauen und in einem Probelauf starten. Die alte Version bleibt dabei online. Der Probelauf bringt auch die Datenbank auf den neuen Stand, Migrationen müssen deshalb zur alten Version passen (nur ergänzen, nichts umbenennen oder löschen).
3. Erst wenn Buchungsseite und Anmeldung im Probelauf antworten, wird umgeschaltet (einige Sekunden Pause).
4. Antwortet die neue Version danach nicht, startet automatisch wieder die alte.

Eine gescheiterte Version steht in `.failed` und wird nicht automatisch wiederholt. Neu versuchen: `bash deploy/update.sh`.
Protokoll: `/var/log/floating-finish-update.log`.

## Datensicherung

Jede Nacht um 3:00 und vor jedem Update, Ergebnis im Backoffice unter Einstellungen → Datensicherung (nur Admins):

- **Datenbank** in `deploy/backups/ff-….sql.gz`: 14 Tage jeder Stand, danach nur die Nacht auf Sonntag, nach 8 Wochen gelöscht.
- **Kundendateien** in `deploy/backups/dateien/`. Gelöschte Dateien bleiben 30 Tage in `dateien-geloescht/`.
- Schlägt eine Sicherung fehl oder bleibt sie aus, bekommen die Admins morgens um 7:00 eine Push-Nachricht.

Diese Kopien liegen auf demselben Server und helfen NICHT, wenn der Server ausfällt. Dafür gibt es im Backoffice „Alles herunterladen“:
eine ZIP-Datei mit Datenbank, allen Tabellen als CSV und den Kundendateien. Sie enthält Kundendaten und gehört an einen geschützten Ort.

Neuer Server aus der ZIP-Datei: erst einrichten wie oben, ZIP auf den Server kopieren, dann `bash deploy/restore.sh floating-finish-….zip`.
Zugangsdaten aus `.env` (z. B. E-Mail) sind nicht enthalten und müssen neu eingetragen werden.
Stände „vor-restore-…“ legt das Zurückspielen an, sie werden nach 8 Wochen gelöscht.
