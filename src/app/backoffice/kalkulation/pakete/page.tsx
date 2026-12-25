import Link from "next/link";
import { packageCalc, packageSchema } from "@/lib/costing";
import { getRules } from "@/lib/costingDb";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { eur } from "@/lib/labels";
import { Card, L, NewTitle, Page, SaveButton } from "../../ui";
import { createCalculation } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pakete kalkulieren" };

export default async function CalculationsPage() {
  await requireArea("angebote");
  const [rules, list, packages, jobs] = await Promise.all([
    getRules(),
    prisma.calculation.findMany({ orderBy: { updatedAt: "desc" }, include: { package: { select: { name: true } }, booking: { select: { number: true, eventName: true } } } }),
    prisma.package.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    prisma.bookingRequest.findMany({ where: { status: { notIn: ["ABGERECHNET", "ABGESAGT"] } }, orderBy: { number: "desc" }, select: { id: true, number: true, eventName: true } }),
  ]);
  return (
    <Page title="Pakete" intro="Ganze Pakete durchrechnen, z. B. 3 Kameras, Anlage und Techniker, mit Fahrt, Verpflegung und Übernachtung.">
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">Kalkulation</th><th className="p-2">Gehört zu</th><th className="p-2 text-right">Kosten</th><th className="p-2 text-right">Preis</th><th className="p-2 text-right">Gewinn</th><th className="p-2">Geändert</th></tr></thead>
          <tbody>
            {list.map((c) => {
              const d = packageSchema.safeParse(c.data);
              const r = d.success ? packageCalc(d.data, rules.scale) : null;
              return (
                <tr key={c.id} className="border-t border-neutral-800">
                  <td className="p-2"><Link href={`/backoffice/kalkulation/pakete/${c.id}`} className="font-medium text-amber-400 hover:underline">{c.name}</Link></td>
                  <td className="p-2 text-xs">{[c.package && `Paket ${c.package.name}`, c.booking && `Job #${c.booking.number} ${c.booking.eventName}`].filter(Boolean).join(", ") || "–"}</td>
                  <td className="p-2 text-right">{r ? eur(r.cost + r.overhead) : "–"}</td>
                  <td className="p-2 text-right font-semibold">{r ? eur(r.price) : "–"}</td>
                  <td className={`p-2 text-right ${r && r.profit < 0 ? "text-red-400" : ""}`}>{r ? eur(r.profit) : "–"}</td>
                  <td className="p-2 text-xs text-neutral-400">{c.updatedAt.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}</td>
                </tr>
              );
            })}
            {list.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-neutral-500">Noch keine Kalkulation. Leg unten die erste an.</td></tr>}
          </tbody>
        </table>
      </div>
      <Card>
        <NewTitle>Neue Kalkulation</NewTitle>
        <form action={createCalculation} className="grid gap-3 sm:grid-cols-3">
          <L label="Name (leer = automatisch)"><input name="name" className="input" placeholder="z. B. 3 Kameras mit Techniker" /></L>
          <L label="Ausgehend von Paket"><select name="packageId" className="input"><option value="">leer anfangen</option>{packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></L>
          <L label="Für Job"><select name="bookingId" className="input"><option value="">ohne Job</option>{jobs.map((j) => <option key={j.id} value={j.id}>#{j.number} {j.eventName}</option>)}</select></L>
          <p className="text-xs text-neutral-500 sm:col-span-2">Mit Paket kommt dessen Anlage mit, mit Job auch Tage, Crew und die Entfernung ab Lager.</p>
          <div className="text-right"><SaveButton label="Anlegen" /></div>
        </form>
      </Card>
    </Page>
  );
}
