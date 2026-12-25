import { requireArea } from "@/lib/gate";
import { COLS, dateText } from "@/lib/articleTable";
import { articleRows } from "@/lib/articleRows";

/** CSV-Export aller Artikel (Semikolon, deutsches Zahlenformat, für Excel). ?leer=1 liefert nur die Kopfzeile als Vorlage. */
export async function GET(req: Request) {
  await requireArea("material");
  const empty = new URL(req.url).searchParams.has("leer");
  const q = (x: string) => (/[;"\r\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
  const lines = [[...COLS.map((c) => c.label), ...(empty ? [] : ["ID"])]];
  if (!empty) for (const r of (await articleRows()).rows) lines.push([...COLS.map((c) => (c.type === "date" ? dateText(r.cells[c.key]) : r.cells[c.key])), r.id]);
  const name = empty ? "artikel-vorlage.csv" : `artikel-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response("\uFEFF" + lines.map((l) => l.map(q).join(";")).join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` } });
}
