import { loadCatalog } from "@/lib/costingDb";
import { rhythmLabel, yearly } from "@/lib/costing";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { eur } from "@/lib/labels";
import { Stat } from "../../kalkulation/fields";
import { Card, Fold, L, Page, SaveButton } from "../../ui";
import { deleteSubscription, saveSubscription } from "../actions";
import { ArticlePicker } from "../ArticlePicker";
import { CostFields } from "../CostFields";

export const dynamic = "force-dynamic";
export const metadata = { title: "Abos" };

const iso = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? "";
const german = (d: Date) => d.toLocaleDateString("de-DE", { timeZone: "UTC" });

export default async function SubscriptionsPage() {
  const { level } = await requireArea("angebote");
  const canEdit = level === "EDIT" || level === "REQUEST";
  const [list, catalog] = await Promise.all([prisma.runningCost.findMany({ where: { type: "ABO" }, orderBy: { name: "asc" }, include: { articles: { select: { id: true, name: true } } } }), loadCatalog()]);
  const today = new Date(new Date().toISOString().slice(0, 10));
  const ended = (c: (typeof list)[number]) => !!c.endDate && c.endDate < today;
  const running = list.filter((c) => !ended(c) && (!c.startDate || c.startDate <= today));
  /** Gesamtbetrag im Jahr: bei „je Stück“ mal Stückzahl. */
  const annual = (c: (typeof list)[number]) => { const y = yearly(c); return y == null ? null : y * (c.perPiece && c.articles.length ? catalog.piecesOf(c) : 1); };
  const year = running.reduce((n, c) => n + (annual(c) ?? 0), 0);
  const soon = running.filter((c) => c.cancelBy && c.cancelBy >= today && +c.cancelBy - +today <= 45 * 864e5);
  // Verbrauchsmaterial, Platzhalter und lose Sets haben keine Stücke, auf die sich ein Abo verteilen ließe
  const options = catalog.articles.filter((a) => a.active && !a.placeholder && a.kind !== "VERBRAUCH" && (!a.isBundle || a.bundleFixed)).map((a) => ({ id: a.id, label: [a.number, a.name].filter(Boolean).join(" · ") }));
  const fields = (c?: (typeof list)[number]) => (
    <>
      <L label="Name"><input name="name" defaultValue={c?.name} placeholder="z. B. SIM-Karten Streaming" required className="input" /></L>
      <L label="Anbieter"><input name="vendor" defaultValue={c?.vendor ?? ""} className="input" /></L>
      <L label="Notiz (Kundennummer, Vertrag)"><input name="note" defaultValue={c?.note ?? ""} className="input" /></L>
      <CostFields c={c} unit="alle Geräte zusammen" rhythm="MONAT:1" />
      <L label="Läuft seit"><input name="startDate" type="date" defaultValue={iso(c?.startDate)} className="input" /></L>
      <L label="Endet am (leer = läuft weiter)"><input name="endDate" type="date" defaultValue={iso(c?.endDate)} className="input" /></L>
      <L label="Spätestens kündigen bis"><input name="cancelBy" type="date" defaultValue={iso(c?.cancelBy)} className="input" /></L>
      <div className="sm:col-span-3"><div className="mb-1 text-xs text-neutral-400">Gehört zu diesen Geräten</div><ArticlePicker options={options} selected={c?.articles.map((a) => a.id) ?? []} /></div>
    </>
  );
  const meta = (c: (typeof list)[number]) => {
    const y = annual(c);
    const target = c.articles.length ? c.articles.map((a) => a.name).join(", ") : "alle Jobs";
    return `${eur(c.amount)} ${rhythmLabel(c)}${c.perPiece && c.articles.length ? " je Stück" : ""}${y != null ? ` · ${eur(y)} im Jahr` : ""} · ${target}${ended(c) ? ` · beendet am ${german(c.endDate!)}` : ""}`;
  };
  return (
    <Page title="Abos" intro="Verträge und Abos, zum Beispiel SIM-Karten, Streaming-Dienste oder Software. Mit Gerät verteilt sich der Preis auf dessen Vermietungen, ohne Gerät auf alle Jobs. Ein gekündigtes Abo bitte nicht löschen, sondern ein Enddatum eintragen, dann stimmen die Auswertungen der Vorjahre weiter.">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Abos pro Monat" value={eur(year / 12)} note={`${running.length} laufende Abos`} tone="main" />
        <Stat label="Abos pro Jahr" value={eur(year)} note={running.some((c) => yearly(c) == null) ? "ohne Abos, die nach Nutzung abrechnen" : undefined} />
        <Stat label="Anteil je Veranstaltungstag" value={eur(year / catalog.rules.general.jobDaysPerYear)} note={`im Schnitt bei ${catalog.rules.general.jobDaysPerYear} Tagen im Jahr laut Vorgaben`} />
      </div>
      {soon.length > 0 && <p role="alert" className="rounded-lg border border-amber-800 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">Kündigungsfrist läuft bald ab: {soon.map((c) => `${c.name} bis ${german(c.cancelBy!)}`).join(", ")}</p>}
      {list.length === 0 && <p className="text-sm text-neutral-500">Noch keine Abos eingetragen.</p>}
      {[...list].sort((a, b) => Number(ended(a)) - Number(ended(b))).map((c) =>
        canEdit ? (
          <Fold key={c.id} title={c.name} meta={meta(c)} muted={ended(c)}>
            <form action={saveSubscription} className="grid gap-3 sm:grid-cols-3"><input type="hidden" name="costId" value={c.id} />{fields(c)}<div><SaveButton /></div></form>
            <form action={deleteSubscription} className="mt-3"><input type="hidden" name="costId" value={c.id} /><button className="text-sm text-red-400 hover:underline">Abo löschen (nur bei Fehleingabe)</button></form>
          </Fold>
        ) : <Card key={c.id} muted={ended(c)}><span className="font-semibold">{c.name}</span> <span className="text-sm text-neutral-400">{meta(c)}</span></Card>,
      )}
      {canEdit && <Fold key={`neu${list.length}`} isNew title="Abo hinzufügen"><form action={saveSubscription} className="grid gap-3 sm:grid-cols-3">{fields()}<div><SaveButton label="Hinzufügen" /></div></form></Fold>}
    </Page>
  );
}
