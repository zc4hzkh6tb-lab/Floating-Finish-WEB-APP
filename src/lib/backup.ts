import "server-only";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { prisma } from "./db";

// Die Sicherung selbst macht deploy/backup.sh im Container „cron“. Die App liest nur und bittet um eine Sicherung.
const DIR = process.env.BACKUP_DIR;
export const KEY_REQUEST = "sicherung.angefordert";
export const KEY_DOWNLOAD = "sicherung.geladen";
/** Nach so vielen Tagen ohne Download erinnert die Seite an eine neue Kopie außerhalb des Servers. */
export const DOWNLOAD_DAYS = 7;

export type BackupStatus = { at: string; ok: boolean; error: string; usedKb: number; freeMb: number };
export type BackupFile = { name: string; path: string; size: number; at: Date };

export const backupEnabled = () => !!DIR;

export async function backupStatus(): Promise<BackupStatus | null> {
  if (!DIR) return null;
  return readFile(path.join(DIR, "status.json"), "utf8").then((t) => JSON.parse(t) as BackupStatus).catch(() => null);
}

/** Vorhandene Datenbank-Stände, der neueste zuerst. */
export async function backupFiles(): Promise<BackupFile[]> {
  if (!DIR) return [];
  const names = (await readdir(DIR).catch(() => [])).filter((n) => /^ff-\d{4}-\d\d-\d\d_\d{4}\.sql\.gz$/.test(n)).sort().reverse();
  const list = await Promise.all(names.map(async (name) => {
    const full = path.join(DIR, name);
    const s = await stat(full).catch(() => null); // kann gerade gelöscht worden sein
    return s && { name, path: full, size: s.size, at: s.mtime };
  }));
  return list.filter((f) => f !== null);
}

/** Was mit der Sicherung nicht stimmt, sonst null. */
export async function backupProblem(): Promise<string | null> {
  if (!DIR) return null;
  const s = await backupStatus();
  if (s && !s.ok) return s.error || "Die letzte Sicherung ist fehlgeschlagen.";
  const last = s ? new Date(s.at) : (await backupFiles())[0]?.at;
  if (!last || Date.now() - last.getTime() > 26 * 36e5) return "Seit mehr als einem Tag gibt es keine neue Sicherung.";
  return null;
}

export async function lastDownload(): Promise<{ at: Date; by: string } | null> {
  const row = await prisma.setting.findUnique({ where: { key: KEY_DOWNLOAD } });
  if (!row) return null;
  const [at, by] = row.value.split("|");
  return { at: new Date(at), by: by ?? "" };
}

const cell = (v: string | null) => {
  if (v == null) return "";
  // Excel würde Texte, die so beginnen, als Formel ausführen
  const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+([.,]\d+)?$/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
};
// Zugangsdaten gehören nicht in lesbare Tabellen. Bilder und Belege stecken nur im Datenbank-Stand.
const SECRET = /password|token|secret|hash|p256dh|endpoint|^auth$/i;

/** Alle Tabellen als CSV (Semikolon, für Excel und Numbers). */
export async function* tablesAsCsv(): AsyncGenerator<{ name: string; csv: string }> {
  const cols = await prisma.$queryRaw<{ t: string; c: string }[]>`
    select c.table_name::text as t, c.column_name::text as c from information_schema.columns c
    join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.data_type <> 'bytea' and c.table_name <> '_prisma_migrations' order by c.table_name, c.ordinal_position`;
  const tables = new Map<string, string[]>();
  for (const { t, c } of cols) if (!SECRET.test(c)) tables.set(t, [...(tables.get(t) ?? []), c]);
  const id = (s: string) => `"${s.replace(/"/g, '""')}"`;
  for (const [t, list] of tables) {
    // Namen stammen aus dem Datenbank-Katalog, nicht aus Eingaben
    const rows = await prisma.$queryRawUnsafe<Record<string, string | null>[]>(`select ${list.map((c) => `${id(c)}::text as ${id(c)}`).join(", ")} from ${id(t)}`);
    if (rows.length) yield { name: t, csv: "\ufeff" + [list.map(cell).join(";"), ...rows.map((r) => list.map((c) => cell(r[c])).join(";"))].join("\r\n") };
  }
}
