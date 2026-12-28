import { requireAdmin } from "@/lib/auth";
import { DOWNLOAD_DAYS, KEY_REQUEST, backupEnabled, backupFiles, backupProblem, backupStatus, lastDownload } from "@/lib/backup";
import { prisma } from "@/lib/db";
import { fmtSize } from "@/lib/uploadLimits";
import { requestBackup } from "../backup-actions";
import { Card, Page } from "../ui";
import AutoRefresh from "./AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Datensicherung" };

const when = (d: Date) => d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " Uhr";

export default async function BackupPage() {
  await requireAdmin();
  const [status, files, problem, loaded, request] = await Promise.all([backupStatus(), backupFiles(), backupProblem(), lastDownload(), prisma.setting.findUnique({ where: { key: KEY_REQUEST } })]);
  const old = !loaded || Date.now() - loaded.at.getTime() > DOWNLOAD_DAYS * 864e5;
  const last = status ? new Date(status.at) : files[0]?.at;
  return (
    <Page title="Datensicherung" intro="Jede Nacht um 3 Uhr und vor jedem Update werden Datenbank und Kundendateien gesichert. Ältere Stände werden automatisch gelöscht.">
      {!backupEnabled() ? (
        <Card>Auf diesem System ist keine Sicherung eingerichtet. Sie läuft nur auf dem eigenen Server.</Card>
      ) : (
        <>
          <Card title="Kopie auf dein Gerät">
            <p className="text-sm text-neutral-300">Eine ZIP-Datei mit allem: Datenbank, alle Tabellen für Excel und alle Kundendateien. Die Sicherungen unten liegen auf demselben Server. Fällt der Server aus, hilft nur diese Kopie.</p>
            <p className={`mt-2 text-sm ${old ? "text-amber-400" : "text-green-400"}`}>{loaded ? `Zuletzt heruntergeladen: ${when(loaded.at)} von ${loaded.by}.` : "Noch nie heruntergeladen."}{old && " Bitte einmal pro Woche eine neue Kopie ziehen."}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {files.length > 0 && <a href="/backoffice/sicherung/download" download className="btn-primary !px-4 !py-2 text-sm">Alles herunterladen</a>}
              {files[0] && <span className="text-xs text-neutral-400">Stand der Datenbank: {when(files[0].at)}</span>}
            </div>
            <p className="mt-3 text-xs text-neutral-500">Die Datei enthält Kundendaten und Personaldaten. Bitte geschützt aufbewahren und nicht weitergeben.</p>
          </Card>
          <Card title="Sicherungen auf dem Server">
            <p className={`text-sm ${problem ? "text-red-400" : "text-green-400"}`}>{problem ?? `Alles in Ordnung. Letzte Sicherung: ${last ? when(last) : "unbekannt"}.`}</p>
            {status && <p className="mt-1 text-xs text-neutral-400">Belegt: {fmtSize(status.usedKb * 1024)} · frei auf dem Server: {fmtSize(status.freeMb * 1024 ** 2)}</p>}
            <form action={requestBackup} className="mt-3">
              <button type="submit" disabled={!!request} className="btn-ghost !px-4 !py-2 text-sm disabled:opacity-50">{request ? "Sicherung startet in höchstens einer Minute …" : "Jetzt sichern"}</button>
            </form>
            {request && <AutoRefresh />}
            <ul className="mt-4 divide-y divide-neutral-800 text-sm">
              {files.map((f) => <li key={f.name} className="flex justify-between gap-3 py-2"><span>{when(f.at)}</span><span className="text-neutral-400">{fmtSize(f.size)}</span></li>)}
            </ul>
            <p className="mt-3 text-xs text-neutral-500">Datenbank: 14 Tage jeder Stand, danach einer pro Woche, nach 8 Wochen gelöscht. Gelöschte Kundendateien bleiben noch 30 Tage in der Sicherung.</p>
          </Card>
        </>
      )}
    </Page>
  );
}
