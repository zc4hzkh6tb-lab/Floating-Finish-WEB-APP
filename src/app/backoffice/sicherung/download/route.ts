import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { ZipFile } from "yazl";
import { requireAdmin } from "@/lib/auth";
import { KEY_DOWNLOAD, backupFiles, tablesAsCsv } from "@/lib/backup";
import { prisma } from "@/lib/db";
import { berlinToday } from "@/lib/tasks";
import { uploadPath } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const readme = (db: string) => `Floating Finish: komplette Datensicherung

datenbank/${db}
  Vollständiger Stand der Datenbank (PostgreSQL). Daraus lässt sich die Software wiederherstellen.
tabellen/
  Dieselben Daten zum Nachschlagen, je Tabelle eine CSV-Datei für Excel oder Numbers. Ohne Passwörter und Zugangsschlüssel.
dateien/
  Von Kunden und Büro hochgeladene Dateien, je Job ein Ordner.
dateien-liste.tsv
  Zuordnung der Dateien, wird beim Wiederherstellen gebraucht.

Wiederherstellen auf dem Server (im Ordner /opt/floating-finish):
  bash deploy/restore.sh DIESE-DATEI.zip

Diese Datei enthält Kundendaten und Personaldaten. Bitte nur an einem geschützten Ort aufbewahren.
`;

/** Ordner- und Dateinamen, die auf Mac und Windows funktionieren und nicht aus dem Archiv herausführen. */
const clean = (s: string) => s.replace(/[\u0000-\u001f<>:"/\\|?*]/g, "_").slice(0, 100).replace(/^[. ]+|[. ]+$/g, "") || "ohne Namen";

/** Alles in einer ZIP-Datei: neuester Datenbank-Stand, Tabellen als CSV und alle Kundendateien. Nur für Admins. */
export async function GET() {
  const user = await requireAdmin();
  const db = (await backupFiles())[0];
  if (!db) return new Response("Es gibt noch keine Sicherung. Bitte zuerst „Jetzt sichern“ drücken und eine Minute warten.", { status: 409 });

  const zip = new ZipFile();
  const raw = { compress: false }; // ohne Komprimierung steht die Größe vorher fest, der Browser erkennt so abgebrochene Downloads
  zip.addBuffer(Buffer.from(readme(db.name)), "LIESMICH.txt", raw);
  zip.addFile(db.path, `datenbank/${db.name}`, raw);
  for await (const t of tablesAsCsv()) zip.addBuffer(Buffer.from(t.csv), `tabellen/${t.name}.csv`, raw);

  const files = await prisma.customerFile.findMany({ where: { complete: true, path: { not: null } }, select: { id: true, name: true, path: true, booking: { select: { number: true, eventName: true } } }, orderBy: { createdAt: "asc" } });
  const list: string[] = [];
  for (const f of files) {
    const full = uploadPath(f.path!);
    if (!(await stat(full).catch(() => null))?.isFile()) continue;
    const dot = f.name.lastIndexOf(".");
    const base = clean(dot > 0 ? f.name.slice(0, dot) : f.name);
    const ext = dot > 0 ? `.${clean(f.name.slice(dot + 1)).slice(0, 10)}` : "";
    const name = `dateien/${f.booking.number} ${clean(f.booking.eventName)}/${base} (${f.id.slice(-6)})${ext}`;
    zip.addFile(full, name, raw);
    list.push(`${f.path}\t${name}\n`);
  }
  zip.addBuffer(Buffer.from(list.join("")), "dateien-liste.tsv", raw);

  const out = zip.outputStream as Readable;
  zip.on("error", (e) => out.destroy(e as Error)); // z. B. Datei während des Downloads gelöscht: Abbruch statt unvollständiger Datei
  // yazl übergibt die Gesamtgröße, in @types/yazl fehlt der Parameter
  const size = await new Promise<number>((done) => (zip.end as (o: object, cb: (total: number) => void) => void).call(zip, {}, done));
  out.once("end", () => {
    const value = `${new Date().toISOString()}|${user.name}`;
    prisma.setting.upsert({ where: { key: KEY_DOWNLOAD }, update: { value }, create: { key: KEY_DOWNLOAD, value } }).catch(() => null);
  });
  return new Response(Readable.toWeb(out) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="floating-finish-${berlinToday()}.zip"`,
      ...(size >= 0 && { "Content-Length": String(size) }),
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
