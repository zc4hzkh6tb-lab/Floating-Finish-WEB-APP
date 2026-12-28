import { requireArea } from "@/lib/gate";
import Link from "next/link";
import type { ArticleKind, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ARTICLE_KIND } from "@/lib/labels";
import { saveArticle } from "../lager-actions";
import { categoryTree } from "@/lib/articles";
import { SET_LABEL, setKind } from "@/lib/sets";
import { TRACKING } from "@/lib/tracking";
import { stockLevels } from "@/lib/stock";
import { Filters } from "../Filters";
import { RowLink } from "../RowLink";
import { Fold, L, Page, SaveButton } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inventar" };

export default async function InventarPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; kat?: string; kind?: string; art?: string; ort?: string; fuehrung?: string }> }) {
  await requireArea("material");
  const sp = await searchParams;
  const tree = await categoryTree();
  const catSel = sp.cat || sp.kat;
  const sub = (id: string): string[] => [id, ...(tree.byId.get(id)?.children.flatMap((c) => sub(c.id)) ?? [])];
  const where: Prisma.ArticleWhereInput = {
    ...(sp.q ? { OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { number: { contains: sp.q, mode: "insensitive" } }, { manufacturer: { contains: sp.q, mode: "insensitive" } }, { internalName: { contains: sp.q, mode: "insensitive" } }, { units: { some: { serial: { contains: sp.q, mode: "insensitive" } } } }] } : {}),
    ...(catSel ? { categoryId: { in: sub(catSel) } } : {}),
    ...(sp.kind ? { kind: sp.kind as ArticleKind } : {}),
    ...(sp.fuehrung ? { tracking: sp.fuehrung, placeholder: false, NOT: { isBundle: true, bundleFixed: false } } : {}),
    ...(sp.art === "loose" ? { isBundle: true, bundleFixed: false } : sp.art === "fixed" ? { isBundle: true, bundleFixed: true } : sp.art === "none" ? { isBundle: false } : {}),
  };
  const [found, { stock, sites, spread, isSpread, siteHave, held, holders }] = await Promise.all([
    prisma.article.findMany({ where, orderBy: [{ number: "asc" }, { name: "asc" }], include: { units: { where: { status: { not: "AUSGEMUSTERT" } }, select: { serial: true } } } }),
    stockLevels(),
  ]);
  const articles = found.filter((a) => !sp.ort || (sp.ort === "personen" ? held.has(a.id) : sp.ort === "offen" ? !isSpread(a.id) && !a.placeholder : isSpread(a.id) && siteHave(a.id, sp.ort) > 0));
  const places = (id: string) => [...sites.filter((s) => (spread.get(id)?.get(s.id) ?? 0) > 0).map((s) => `${s.name} ${spread.get(id)!.get(s.id)}`), ...[...(held.get(id) ?? [])].map(([u, n]) => `bei ${holders.get(u)} ${n}`)].join(" · ");
  const categories = tree.flat.map((c) => ({ id: c.id, name: c.path }));
  const tiedNote = (id: string) => {
    const s = stock.get(id);
    if (!s?.tied) return null;
    return <div className={`text-xs ${s.tied > s.owned ? "text-red-300" : "text-neutral-500"}`} title="Der Rest steckt fest in Einheiten, z. B. Koffern">{s.tied > s.owned ? `⚠ ${s.tied} in Einheiten verplant` : `${s.have} einzeln buchbar`}</div>;
  };
  return (
    <Page title="Inventar" intro="Alle Geräte, Kabel und Zubehörteile. Geräte werden einzeln mit Seriennummer, Kaufpreis und Kaufdatum geführt, Kabel und Kleinteile als Menge. Artikel fließen in Anlagen, Add-ons und Job-Positionen." actions={<><Link href="/backoffice/inventar/etiketten" className="btn-ghost">🏷 Alle QR-Etiketten</Link></>}>
      <Filters active={[catSel, sp.kind, sp.art, sp.ort, sp.fuehrung].filter(Boolean).length} search={<L label="Suche" className="min-w-0 flex-1 lg:min-w-56"><input name="q" type="search" defaultValue={sp.q} placeholder="Name, Nr., Hersteller, Seriennr." className="input" /></L>}>
        <L label="Kategorie">
          <select name="cat" defaultValue={catSel ?? ""} className="input"><option value="">alle</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </L>
        <L label="Art">
          <select name="kind" defaultValue={sp.kind ?? ""} className="input"><option value="">alle</option>{Object.entries(ARTICLE_KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </L>
        <L label="Führung">
          <select name="fuehrung" defaultValue={sp.fuehrung ?? ""} className="input"><option value="">alle</option><option value="EINZEL">Einzeln mit Seriennummer</option><option value="MENGE">Menge</option></select>
        </L>
        <L label="Sets">
          <select name="art" defaultValue={sp.art ?? ""} className="input"><option value="">alle</option><option value="none">Einzelartikel</option><option value="loose">Lose Sets</option><option value="fixed">Feste Einheiten</option></select>
        </L>
        {(sites.length > 0 || held.size > 0) && <L label="Lagerort"><select name="ort" defaultValue={sp.ort ?? ""} className="input"><option value="">alle</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}{held.size > 0 && <option value="personen">bei Personen</option>}<option value="offen">nicht verteilt</option></select></L>}
      </Filters>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
            <tr><th className="p-2">Nr.</th><th className="p-2">Artikel</th><th className="p-2">Kategorie</th><th className="p-2">Art</th><th className="p-2 text-right">Bestand</th><th className="p-2">Führung</th><th className="p-2">{sites.length ? "Lagerort / Lagerplatz" : "Lagerplatz"}</th><th className="p-2">Kunde sieht</th></tr>
          </thead>
          <tbody>
            {articles.map((a) => {
              const defect = a.placeholder || setKind(a) === "loose" ? 0 : (stock.get(a.id)?.broken ?? 0);
              const serials = a.units.filter((u) => u.serial).length;
              return (
                <RowLink key={a.id} href={`/backoffice/inventar/${a.id}`} className={`border-t border-neutral-800 ${a.active ? "" : "opacity-50"}`}>
                  <td className="p-2 font-mono text-xs text-neutral-400">{a.number ?? "–"}</td>
                  <td className="ff-main p-2"><span className="font-medium text-amber-400">{a.name}</span>{a.isBundle && <span className={`ml-2 whitespace-nowrap rounded px-1.5 text-[10px] ${a.bundleFixed ? "bg-sky-900/60 text-sky-200" : "bg-violet-900/60 text-violet-200"}`}>{SET_LABEL[setKind(a)]}</span>}<div className="text-xs text-neutral-500">{[[a.manufacturer, a.model].filter(Boolean).join(" "), a.internalName].filter(Boolean).join(" · ")}</div></td>
                  <td className="p-2 text-xs">{a.categoryId ? tree.byId.get(a.categoryId)?.path : "–"}</td>
                  <td className="p-2">{ARTICLE_KIND[a.kind]}</td>
                  <td className="p-2 text-right">{a.placeholder ? <span className="text-xs text-emerald-300">Platzhalter</span> : setKind(a) === "loose" ? <span className="text-neutral-400" title="So oft lässt sich das Set aus dem Bestand der Teile zusammenstellen">{stock.get(a.id)?.have ?? 0}× möglich</span> : <>{stock.get(a.id)?.total ?? 0} {a.unit}</>}{tiedNote(a.id)}</td>
                  <td className="p-2">{a.placeholder || setKind(a) === "loose" ? "–" : a.tracking === "EINZEL" ? <>Einzeln<span className={`ml-1 text-xs ${serials < a.units.length ? "text-amber-300" : "text-neutral-500"}`}>{serials < a.units.length ? `${a.units.length - serials} ohne Seriennr.` : ""}</span></> : <span className="text-neutral-400">Menge</span>}{defect > 0 && <span className="ml-1 rounded bg-red-900/60 px-1.5 text-xs text-red-300">{defect} defekt</span>}</td>
                  <td className="p-2">{places(a.id) && <div>{places(a.id)}</div>}<span className={places(a.id) ? "text-xs text-neutral-500" : ""}>{a.storage ?? (places(a.id) ? "" : "–")}</span></td>
                  <td className="p-2">{a.customerVisible ? "ja" : "–"}</td>
                </RowLink>
              );
            })}
            {articles.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-neutral-500">Keine Artikel gefunden.</td></tr>}
          </tbody>
        </table>
      </div>
      <Fold isNew title="Neuer Artikel">
        <form action={saveArticle} className="grid gap-3 sm:grid-cols-4">
          <L label="Name" className="sm:col-span-2"><input name="name" className="input" required /></L>
          <L label="Kategorie"><select name="categoryId" className="input"><option value="">–</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
          <L label="Art"><select name="kind" className="input">{Object.entries(ARTICLE_KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
          <L label="Bestand"><input name="quantity" type="number" min={0} defaultValue={1} className="input" /></L>
          <L label="Führung"><select name="tracking" className="input"><option value="">automatisch (Geräte einzeln, sonst Menge)</option>{Object.entries(TRACKING).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
          <L label="Einheit"><input name="unit" defaultValue="Stk" className="input" /></L>
          <L label="Hersteller"><input name="manufacturer" className="input" /></L>
          <L label="Modell"><input name="model" className="input" /></L>
          <L label="Interne Bezeichnung"><input name="internalName" className="input" /></L>
          <L label="Zusammenstellung"><select name="setKind" className="input">{Object.entries(SET_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
          <L label="Mietpreis / Tag (€)"><input name="rentalPrice" className="input" /></L>
          <L label="Verkaufspreis (€)"><input name="salePrice" className="input" /></L>
          <L label="Artikelnummer (leer = automatisch)"><input name="number" className="input" /></L>
          <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" name="customerVisible" className="size-4 accent-amber-500" />Kunde sieht diesen Artikel (Vorschlag für Anlagen)</label>
          <div><SaveButton label="Anlegen" /></div>
        </form>
      </Fold>
    </Page>
  );
}
