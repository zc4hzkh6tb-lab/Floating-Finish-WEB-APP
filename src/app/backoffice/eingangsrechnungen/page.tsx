import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { eur } from "@/lib/labels";
import { PURCHASE_STATUS, catLabel } from "@/lib/purchases";
import { Page } from "../ui";
import { Upload } from "./Upload";

export const dynamic = "force-dynamic";
export const metadata = { title: "Eingangsrechnungen" };

const TABS = [["pruefen", "Zu prüfen"], ["offen", "Offen"], ["faellig", "Überfällig"], ["alle", "Alle"]] as const;
const date = (d: Date) => d.toLocaleDateString("de-DE", { timeZone: "UTC" });

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ filter?: string; jahr?: string; q?: string }> }) {
  const { level } = await requireArea("einkauf");
  const sp = await searchParams;
  const today = new Date(new Date().toISOString().slice(0, 10));
  const where: Record<string, Prisma.PurchaseInvoiceWhereInput> = { pruefen: { status: "PRUEFEN" }, offen: { status: "OFFEN" }, faellig: { status: "OFFEN", dueDate: { lt: today } }, alle: {} };
  const [toCheck, open, span] = await Promise.all([
    prisma.purchaseInvoice.count({ where: where.pruefen }),
    prisma.purchaseInvoice.findMany({ where: where.offen, select: { net: true, vat: true, dueDate: true } }),
    prisma.purchaseInvoice.aggregate({ _min: { date: true }, _max: { date: true } }),
  ]);
  const filter = TABS.some(([k]) => k === sp.filter) ? sp.filter! : toCheck ? "pruefen" : "alle";
  const [first, last] = [span._min.date?.getUTCFullYear() ?? today.getFullYear(), Math.max(span._max.date?.getUTCFullYear() ?? 0, today.getFullYear())];
  const years = Array.from({ length: Math.min(20, last - first + 1) }, (_, i) => last - i);
  const year = Number(sp.jahr) || null;
  const q = sp.q?.trim() ?? "";
  const has = { contains: q, mode: "insensitive" as const };
  const nr = q.match(/^E-?(\d{1,8})$/i)?.[1];
  const list = await prisma.purchaseInvoice.findMany({
    where: {
      ...where[filter],
      ...(year ? { date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } } : {}),
      ...(q ? { OR: [{ supplierName: has }, { invoiceNo: has }, { note: has }, { lines: { some: { name: has } } }, ...(nr ? [{ number: Number(nr) }] : [])] } : {}),
    },
    include: { lines: { orderBy: { sortOrder: "asc" }, select: { category: true, booking: { select: { number: true, eventName: true } } } } },
    orderBy: [{ date: "desc" }, { number: "desc" }],
    take: 500,
  });
  const late = open.filter((i) => i.dueDate && i.dueDate < today);
  const total = (l: { net: number; vat: number }[]) => l.reduce((n, i) => n + i.net + i.vat, 0);
  const href = (p: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ filter, jahr: sp.jahr, q: q || undefined, ...p }).filter((e): e is [string, string] => !!e[1]))}`;
  const chip = (on: boolean) => `rounded-full border px-3 py-1 text-sm ${on ? "border-amber-500 bg-amber-500 font-semibold text-black" : "border-neutral-700"}`;
  const exportYear = year ?? today.getFullYear();
  return (
    <Page
      title="Eingangsrechnungen"
      intro="Rechnungen von Lieferanten, Freelancern, Hotels usw. E-Rechnungen werden vollständig ausgelesen, bei normalen PDFs schlägt das Tool die Angaben vor. Erst nach deiner Prüfung zählt eine Rechnung im Job und in der Auswertung."
      actions={<>{level !== "VIEW" && <Link href="/backoffice/eingangsrechnungen/neu" className="btn-ghost">＋ Ohne Datei eintragen</Link>}<a href={`/backoffice/eingangsrechnungen/export?jahr=${exportYear}`} className="btn-ghost">⤓ Export {exportYear} (CSV)</a></>}
    >
      {level !== "VIEW" && <Upload />}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={`rounded-xl border p-4 ${toCheck ? "border-amber-700" : "border-neutral-800"}`}><div className="text-xs text-neutral-400">Zu prüfen</div><div className="text-2xl font-bold">{toCheck}</div></div>
        <div className="rounded-xl border border-neutral-800 p-4"><div className="text-xs text-neutral-400">Noch zu bezahlen (brutto)</div><div className="text-2xl font-bold">{eur(total(open))}</div></div>
        <div className={`rounded-xl border p-4 ${late.length ? "border-red-800" : "border-neutral-800"}`}><div className="text-xs text-neutral-400">Davon überfällig</div><div className="text-2xl font-bold">{late.length} · {eur(total(late))}</div></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {TABS.map(([k, l]) => <Link key={k} href={href({ filter: k })} className={chip(filter === k)}>{l}{k === "pruefen" && toCheck > 0 ? ` (${toCheck})` : ""}</Link>)}
        <form className="ml-auto flex flex-wrap gap-2">
          <input type="hidden" name="filter" value={filter} />
          <select name="jahr" defaultValue={sp.jahr ?? ""} aria-label="Jahr" className="input !w-auto !py-1.5"><option value="">alle Jahre</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
          <input name="q" defaultValue={q} placeholder="Lieferant, Nummer, Text" aria-label="Suche" className="input !w-52 !py-1.5" />
          <button className="btn-ghost !py-1.5">Suchen</button>
        </form>
      </div>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-left text-sm">
          <thead className="bg-neutral-900 text-xs text-neutral-400">
            <tr><th className="p-3">Beleg</th><th className="p-3">Lieferant</th><th className="p-3">Datum</th><th className="p-3">Kostenart</th><th className="p-3">Job</th><th className="p-3 text-right">netto</th><th className="p-3 text-right">brutto</th><th className="p-3">fällig</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody>
            {list.map((i) => {
              const cats = [...new Set(i.lines.map((l) => catLabel(l.category)))];
              const jobs = [...new Set(i.lines.flatMap((l) => (l.booking ? [`#${l.booking.number} ${l.booking.eventName}`] : [])))];
              const over = i.status === "OFFEN" && i.dueDate && i.dueDate < today;
              const link = `/backoffice/eingangsrechnungen/${i.id}`;
              return (
                <tr key={i.id} className="border-t border-neutral-800 hover:bg-neutral-900">
                  <td className="ff-first ff-bare p-3"><Link href={link} className="whitespace-nowrap font-mono text-amber-400">E-{i.number}</Link></td>
                  <td className="ff-main p-3"><Link href={link} className="hover:text-amber-400">{i.supplierName || "Lieferant fehlt"}</Link>{i.invoiceNo && <div className="text-xs text-neutral-500">{i.invoiceNo}</div>}</td>
                  <td className="p-3">{date(i.date)}</td>
                  <td className="p-3">{cats.slice(0, 2).join(", ")}{cats.length > 2 && ` +${cats.length - 2}`}</td>
                  <td className="p-3">{jobs[0] ?? "–"}{jobs.length > 1 && ` +${jobs.length - 1}`}</td>
                  <td className="p-3 text-right tabular-nums">{eur(i.net)}</td>
                  <td className="p-3 text-right tabular-nums">{eur(i.net + i.vat)}</td>
                  <td className={`p-3 ${over ? "font-semibold text-red-400" : ""}`}>{i.dueDate ? date(i.dueDate) : "–"}</td>
                  <td className={`whitespace-nowrap p-3 ${over ? "text-red-400" : i.status === "PRUEFEN" ? "text-amber-300" : i.status === "BEZAHLT" ? "text-emerald-400" : ""}`}>{over ? "überfällig" : PURCHASE_STATUS[i.status]}</td>
                </tr>
              );
            })}
            {list.length === 0 && <tr><td colSpan={9} className="p-6 text-center text-neutral-500">Keine Eingangsrechnungen.</td></tr>}
          </tbody>
        </table>
      </div>
    </Page>
  );
}
