import { categoryTree } from "@/lib/articles";
import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { ARTICLE_KIND, UNIT_STATUS } from "@/lib/labels";
import { SET_LABEL, setKind } from "@/lib/sets";
import { addBundleItem, saveBundleItem, setBundle, deleteArticle, deleteMaintenance, deleteUnit, doneMaintenance, saveArticle, saveMaintenance, saveUnit } from "../../lager-actions";
import { INTERVALS, daysUntil, intervalLabel } from "@/lib/maintenance";
import { bundleStats } from "@/lib/bundles";
import { stockLevels } from "@/lib/stock";
import { Holdings } from "../personen/Holdings";
import { holdingData } from "../personen/data";
import { Costs } from "./Costs";
import { Distribution } from "../standorte/Distribution";
import { Back, Card, L, NewTitle, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";

export default async function ArticlePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ set?: string }> }) {
  const { perms, level: access } = await requireArea("material");
  const { id } = await params;
  const sp = await searchParams;
  const [a, categories] = await Promise.all([
    prisma.article.findUnique({
      where: { id },
      include: { units: { orderBy: { inventoryNo: "asc" } }, maintenance: { orderBy: { nextDue: "asc" }, include: { unit: true } }, rigItems: { include: { rig: true } }, addonItems: { include: { addon: true } }, materialItems: { include: { booking: true }, orderBy: { booking: { createdAt: "desc" } }, take: 20 } },
    }),
    categoryTree().then((t) => t.flat.map((c) => ({ id: c.id, name: c.path }))),
  ]);
  if (!a) notFound();
  if (a.placeholder) redirect("/backoffice/inventar/platzhalter");
  const [bundle, allArticles, usedIn, levels, held, people] = await Promise.all([
    bundleStats(a.id),
    prisma.article.findMany({ where: { active: true, placeholder: false, NOT: { id: a.id } }, orderBy: { number: "asc" }, select: { id: true, number: true, name: true } }),
    prisma.bundleItem.findMany({ where: { articleId: a.id }, include: { bundle: { select: { id: true, name: true, isBundle: true, bundleFixed: true } } } }),
    stockLevels(),
    holdingData({ articleId: id }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const kind = setKind(a);
  const level = bundle.stock.get(a.id);
  // Teile, von denen mehr in festen Einheiten stecken als überhaupt da sind
  const overTied = kind === "fixed" ? bundle.items.map((i) => ({ name: i.article.name, s: bundle.stock.get(i.articleId) })).filter((x) => x.s && x.s.tied > x.s.owned) : [];
  const fmt = (n: number, d = 1) => n.toLocaleString("de-DE", { maximumFractionDigits: d });
  const unitFields = (u?: (typeof a.units)[number]) => (
    <>
      <input type="hidden" name="articleId" value={a.id} />
      <L label="Inventar-Nr."><input name="inventoryNo" defaultValue={u?.inventoryNo ?? ""} className="input" /></L>
      <L label="Seriennummer"><input name="serial" defaultValue={u?.serial ?? ""} className="input" /></L>
      <L label="Status"><select name="status" defaultValue={u?.status ?? "OK"} className="input">{Object.entries(UNIT_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
      <L label="Liegt"><select name="place" defaultValue={u?.holderId ? `u:${u.holderId}` : (u?.siteId ?? "")} className="input"><option value="">–</option>{levels.sites.length > 0 && <optgroup label="Lagerort">{levels.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>}<optgroup label="Bei Person">{people.map((p) => <option key={p.id} value={`u:${p.id}`}>{p.name}</option>)}</optgroup></select></L>
      <L label="Kaufdatum"><input name="purchaseDate" type="date" defaultValue={u?.purchaseDate?.toISOString().slice(0, 10) ?? ""} className="input" /></L>
      <L label="Notiz"><input name="note" defaultValue={u?.note ?? ""} className="input" /></L>
      <L label="Scan-Code (optional)"><input name="code" defaultValue={u?.code ?? ""} placeholder="leer = eigener QR" className="input" /></L>
      <L label="Laufzeit (Std.)"><input name="hours" type="number" step="0.5" defaultValue={u?.hours ?? 0} className="input" /></L>
    </>
  );
  const masterData = (
      <Card>
        <form action={saveArticle} className="grid gap-3 sm:grid-cols-4">
          <input type="hidden" name="id" value={a.id} />
          <L label="Name" className="sm:col-span-2"><input name="name" defaultValue={a.name} className="input" required /></L>
          <L label="Artikelnummer (leer = nächste freie)"><input name="number" defaultValue={a.number ?? ""} className="input" /></L>
          <L label="Kategorie"><select name="categoryId" defaultValue={a.categoryId ?? ""} className="input"><option value="">–</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
          <L label="Art"><select name="kind" defaultValue={a.kind} className="input">{Object.entries(ARTICLE_KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
          <L label="Hersteller"><input name="manufacturer" defaultValue={a.manufacturer ?? ""} className="input" /></L>
          <L label="Modell"><input name="model" defaultValue={a.model ?? ""} className="input" /></L>
          <L label="Interne Bezeichnung"><input name="internalName" defaultValue={a.internalName ?? ""} className="input" /></L>
          <L label="Lagerplatz"><input name="storage" defaultValue={a.storage ?? ""} className="input" /></L>
          <L label="Barcode (Mengenartikel, optional)"><input name="barcode" defaultValue={a.barcode ?? ""} placeholder="z. B. EAN vom Hersteller" className="input" /></L>
          {kind === "loose" ? (
            <L label="Bestand"><input type="hidden" name="quantity" value={a.quantity} /><div className="input !bg-transparent text-neutral-400">{level?.have ?? 0}× aus Teilen möglich</div></L>
          ) : (
            <L label={level?.tied ? `Bestand gesamt – ${fmt(level.have)} einzeln buchbar, ${fmt(level.tied)} fest verbaut` : kind === "fixed" ? "Bestand (Anzahl Einheiten)" : "Bestand"}><input name="quantity" type="number" defaultValue={a.quantity} className="input" /></L>
          )}
          <L label="Einheit"><input name="unit" defaultValue={a.unit} className="input" /></L>
          <L label={a.isBundle ? `Gewicht (kg) – leer = Summe ${fmt(bundle.weight)} kg` : "Gewicht (kg)"}><input name="weightKg" type="number" step="0.01" defaultValue={a.weightKg ?? ""} placeholder={a.isBundle ? fmt(bundle.weight) : ""} className="input" /></L>
          <L label="Länge (cm)"><input name="lengthCm" type="number" step="0.1" defaultValue={a.lengthCm ?? ""} className="input" /></L>
          <L label="Breite (cm)"><input name="widthCm" type="number" step="0.1" defaultValue={a.widthCm ?? ""} className="input" /></L>
          <L label="Höhe (cm)"><input name="heightCm" type="number" step="0.1" defaultValue={a.heightCm ?? ""} className="input" /></L>
          <L label={`Volumen${a.lengthCm && a.widthCm && a.heightCm ? "" : " (aus L×B×H)"}`}><div className="input !bg-transparent text-neutral-400">{a.lengthCm && a.widthCm && a.heightCm ? `${((a.lengthCm * a.widthCm * a.heightCm) / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} l` : "–"}</div></L>
          <L label="Leistung (W)"><input name="powerW" type="number" step="1" defaultValue={a.powerW ?? ""} className="input" /></L>
          <L label="Spannung / Anschluss"><input name="voltage" defaultValue={a.voltage ?? ""} placeholder="230 V Schuko, 400 V CEE …" className="input" /></L>
          <L label="Einkaufspreis (€)"><input name="purchasePrice" type="number" step="0.01" defaultValue={a.purchasePrice ?? ""} className="input" /></L>
          <L label="Mietpreis / Tag (€)"><input name="rentalPrice" type="number" step="0.01" defaultValue={a.rentalPrice ?? ""} className="input" /></L>
          <L label="Verkaufspreis (€)"><input name="salePrice" type="number" step="0.01" defaultValue={a.salePrice ?? ""} className="input" /></L>
          <L label="Notizen" className="sm:col-span-3"><input name="notes" defaultValue={a.notes ?? ""} className="input" /></L>
          <div className="flex flex-wrap items-center gap-4 sm:col-span-4">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="customerVisible" defaultChecked={a.customerVisible} className="size-4 accent-amber-500" />Kunde sieht diesen Artikel</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={a.active} className="size-4 accent-amber-500" />aktiv</label>
            <SaveButton />
          </div>
        </form>
      </Card>
  );
  const composition = (
    <>
      <h2 id="set" className="pt-4 text-lg font-semibold">Zusammenstellung {a.isBundle && <span className={`ml-2 rounded px-2 py-0.5 text-xs ${a.bundleFixed ? "bg-sky-900/60 text-sky-200" : "bg-violet-900/60 text-violet-200"}`}>{SET_LABEL[kind]} · {bundle.items.length} Teile</span>}</h2>
      <Card>
        {sp.set && <p className="mb-3 rounded-lg border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">{sp.set === "kreis" ? "Das geht nicht: Dieses Teil enthält das Set bereits selbst." : "Artikel nicht gefunden. Bitte einen Eintrag aus der Liste wählen."}</p>}
        <form action={setBundle} className="mb-4 space-y-2">
          <input type="hidden" name="id" value={a.id} />
          {([
            ["none", "Ein einzelner Artikel ohne Bestandteile."],
            ["loose", "Zum schnellen Buchen, z. B. Kamera mit Stativ, Akku und Kabeln. Die Teile bleiben auch einzeln voll buchbar, der Bestand rechnet nur mit den Teilen."],
            ["fixed", "Nur zusammen vermietbar, z. B. Kamerakoffer mit Kamera, Ladegerät und Monitor. Die Teile darin sind gebunden und fehlen im einzeln buchbaren Bestand."],
          ] as const).map(([k, help]) => (
            <label key={k} className="flex items-start gap-2 text-sm">
              <input type="radio" name="setKind" value={k} defaultChecked={kind === k} className="mt-0.5 size-4 accent-amber-500" />
              <span><span className="font-semibold">{SET_LABEL[k]}</span> <span className="text-neutral-400">{help}</span></span>
            </label>
          ))}
          <div className="flex flex-wrap items-end gap-3">
            <L label="Anzahl fester Einheiten (nur bei „Feste Einheit“)"><input name="quantity" type="number" min={0} defaultValue={Math.max(kind === "fixed" ? 0 : 1, a.quantity)} className="input !w-28" /></L>
            <SaveButton />
          </div>
        </form>
        {bundle.items.length > 0 && (
          <table className="mb-3 w-full text-sm">
            <thead className="text-left text-xs text-neutral-400"><tr><th className="py-1">Menge</th><th>Artikel</th><th className="text-right">einzeln buchbar</th><th className="text-right">Gewicht</th><th /></tr></thead>
            <tbody>
              {bundle.items.map((i) => (
                <tr key={i.id} className="border-t border-neutral-800">
                  <td className="py-1">
                    <form action={saveBundleItem} className="flex items-center gap-1"><input type="hidden" name="itemId" value={i.id} /><input name="quantity" type="number" step="0.5" min={0.5} defaultValue={i.quantity} className="input !w-20 !py-1" /><button className="text-xs text-amber-400">✓</button></form>
                  </td>
                  <td><Link href={`/backoffice/inventar/${i.articleId}`} className="hover:text-amber-300"><span className="font-mono text-xs text-neutral-500">{i.article.number}</span> {i.article.name}</Link></td>
                  <td className="text-right text-xs text-neutral-400">{fmt(bundle.stock.get(i.articleId)?.have ?? 0)}</td>
                  <td className="text-right text-xs text-neutral-400">{i.article.weightKg != null ? `${fmt(i.article.weightKg * i.quantity)} kg` : "–"}</td>
                  <td className="text-right"><form action={saveBundleItem}><input type="hidden" name="itemId" value={i.id} /><button name="delete" value="1" className="text-xs text-red-400">entfernen</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {overTied.length > 0 && <p className="mb-3 rounded-lg border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">⚠ In den festen Einheiten stecken mehr Teile, als im Bestand sind: {overTied.map((x) => `${x.name} (${fmt(x.s!.tied)} verplant, ${fmt(x.s!.owned)} einsatzbereit)`).join(", ")}. Bitte Bestand der Teile oder Anzahl der Einheiten anpassen.</p>}
        <form action={addBundleItem} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={a.id} />
          <L label="Teil hinzufügen" className="min-w-64 flex-1">
            <input name="article" list="ff-bundle-articles" placeholder="Nummer oder Name tippen …" className="input" required />
            <datalist id="ff-bundle-articles">{allArticles.map((x) => <option key={x.id} value={`${x.number ?? ""} · ${x.name}`} />)}</datalist>
          </L>
          <L label="Menge"><input name="quantity" type="number" step="0.5" min={0.5} defaultValue={1} className="input !w-24" /></L>
          <SaveButton label="Hinzufügen" />
        </form>
        {a.isBundle && bundle.items.length > 0 && (
          <div className="mt-3 grid gap-2 rounded-lg border border-violet-900/60 bg-violet-950/20 p-3 text-sm sm:grid-cols-4">
            <div><div className="text-xs text-neutral-400">Gewicht</div>{a.weightKg != null ? <>{fmt(a.weightKg)} kg <span className="text-xs text-neutral-500">(überschrieben, Teile: {fmt(bundle.weight)} kg)</span></> : <>{fmt(bundle.weight)} kg <span className="text-xs text-neutral-500">aus Teilen</span></>}{bundle.missing > 0 && <div className="text-xs text-amber-300">{bundle.missing} Teile ohne Gewicht</div>}</div>
            <div><div className="text-xs text-neutral-400">Volumen</div>{a.lengthCm && a.widthCm && a.heightCm ? <>{fmt((a.lengthCm * a.widthCm * a.heightCm) / 1000)} l <span className="text-xs text-neutral-500">(eigene Maße)</span></> : <>{fmt(bundle.volume)} l <span className="text-xs text-neutral-500">aus Teilen</span></>}</div>
            <div><div className="text-xs text-neutral-400">Leistung</div>{a.powerW != null ? `${fmt(a.powerW, 0)} W` : `${fmt(bundle.power, 0)} W aus Teilen`}</div>
            <div><div className="text-xs text-neutral-400">{kind === "fixed" ? "Einheiten einsatzbereit" : "Aus Bestand möglich"}</div>{level?.have ?? 0}×</div>
          </div>
        )}
      </Card>
    </>
  );
  return (
    <Page title={a.name} back={<span className="flex gap-4"><Back href="/backoffice/inventar" label="Inventar" />{a.isBundle && <Back href="/backoffice/inventar/sets" label="Sets & feste Einheiten" />}</span>} actions={perms.angebote !== "NONE" && <Link href={`/backoffice/kalkulation/geraete/${a.id}`} className="btn-ghost">Mietpreis berechnen</Link>}>
      {/* Bei Sets stehen die Teile oben */}
      {a.isBundle ? <>{composition}{masterData}</> : <>{masterData}{composition}</>}
      {levels.sites.length > 0 && (
        <>
          <h2 id="standorte" className="pt-4 text-lg font-semibold">Lagerorte</h2>
          {kind === "loose" ? <p className="text-sm text-neutral-400">Aus den Teilen vor Ort möglich: {levels.sites.map((s) => `${s.name} ${levels.siteHave(a.id, s.id)}×`).join(", ")}</p> : <Distribution readOnly={access === "VIEW"} sites={levels.sites.map((s) => ({ id: s.id, name: s.name }))} rows={[{ id: a.id, number: a.number, name: a.name, categoryId: a.categoryId, fixed: kind === "fixed", total: level?.toSpread ?? 0, at: Object.fromEntries(levels.spread.get(a.id) ?? []) }]} />}
        </>
      )}
      {kind !== "loose" && (
        <>
          <h2 id="personen" className="pt-4 text-lg font-semibold">Liegt bei</h2>
          <p className="text-sm text-neutral-400">Stücke, die jemand zu Hause hat. Sie sind nicht frei buchbar und kommen mit, sobald die Person auf einer Position mit eigenem Material zusagt.</p>
          <Card><Holdings rows={held.rows} positions={held.positions} sites={held.sites} people={people} articleId={a.id} readOnly={access === "VIEW"} /></Card>
        </>
      )}
      {usedIn.length > 0 && <p className="text-sm text-neutral-400">Steckt in: {usedIn.map((u, n) => <span key={u.id}>{n ? ", " : ""}<Link href={`/backoffice/inventar/${u.bundle.id}#set`} className="text-amber-400">{u.bundle.name}</Link> ({u.quantity}×, {SET_LABEL[setKind(u.bundle)]})</span>)}</p>}

      <div className="flex items-end justify-between pt-4">
        <h2 className="text-lg font-semibold">Einzelgeräte ({a.units.length})</h2>
        <Link href={`/backoffice/inventar/etiketten?artikel=${a.id}`} target="_blank" className="btn-ghost !py-1.5 text-sm">🏷 QR-Etiketten drucken</Link>
      </div>
      {kind === "fixed" && <p className="text-sm text-sky-200/80">Ist ein Teil im Koffer defekt, setze hier den Koffer auf „defekt“ und nicht das Teil. So zählt der Ausfall nur einmal.</p>}
      <p className="text-sm text-neutral-400">Für Geräte, die einzeln mit Inventar- oder Seriennummer geführt werden. Jedes Gerät hat einen QR-Code zum Scannen beim Packen und bei der Rückgabe; Laufzeit wird bei der Rückgabe automatisch hochgezählt.</p>
      {a.units.map((u) => (
        <Card key={u.id}>
          <div className="flex flex-wrap items-end gap-3">
            <form action={saveUnit} className="grid flex-1 gap-3 sm:grid-cols-4">
              <input type="hidden" name="id" value={u.id} />
              {unitFields(u)}
              <div className="flex items-end"><SaveButton /></div>
            </form>
            <form action={deleteUnit}><input type="hidden" name="id" value={u.id} /><input type="hidden" name="articleId" value={a.id} /><button className="btn-ghost text-red-400">×</button></form>
          </div>
        </Card>
      ))}
      <Card>
        <NewTitle>Gerät erfassen</NewTitle>
        <form action={saveUnit} className="grid gap-3 sm:grid-cols-4">{unitFields()}<div className="flex items-end"><SaveButton label="Hinzufügen" /></div></form>
      </Card>

      {kind === "loose" ? <><h2 id="kosten" className="pt-4 text-lg font-semibold">Kosten (intern)</h2><p className="text-sm text-neutral-400">Ein loses Set hat keine eigenen Kosten. Trag Neupreis, Wartung und Abos bei den Teilen ein.</p></> : <Costs articleId={a.id} canEdit={access === "EDIT" || access === "REQUEST"} seesPrices={perms.angebote !== "NONE"} />}

      <h2 id="pruefungen" className="pt-4 text-lg font-semibold">Prüfungen & Wartung ({a.maintenance.length})</h2>
      <p className="text-sm text-neutral-400">Wiederkehrende Aufgaben mit Erinnerung, z. B. Akkus alle 3 Monate laden oder jährliche Elektroprüfung. Fällige Prüfungen erscheinen unter Lager → Prüfungen und als Hinweis im Menü.</p>
      {a.maintenance.map((t) => {
        const d = daysUntil(t.nextDue);
        return (
          <Card key={t.id} muted={!t.active}>
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-48 flex-1">
                <div className="font-semibold">{t.name}{t.unit && <span className="ml-2 text-xs text-neutral-400">nur {t.unit.inventoryNo ?? t.unit.serial}</span>}</div>
                <div className="text-xs text-neutral-400">{intervalLabel(t.intervalDays)} · zuletzt {t.lastDone ? `${t.lastDone.toLocaleDateString("de-DE")} (${t.lastBy})` : "noch nie"}</div>
              </div>
              <span className={`rounded px-2 py-1 text-xs font-semibold ${d < 0 ? "bg-red-600/30 text-red-200" : d <= 7 ? "bg-amber-600/30 text-amber-200" : "bg-neutral-800 text-neutral-300"}`}>
                {d < 0 ? `${-d} Tage überfällig` : d === 0 ? "heute fällig" : `fällig ${t.nextDue.toLocaleDateString("de-DE", { timeZone: "UTC" })}`}
              </span>
              <form action={doneMaintenance}><input type="hidden" name="id" value={t.id} /><button className="btn-primary !py-1.5 text-sm">✓ Erledigt</button></form>
            </div>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-xs text-neutral-400">bearbeiten</summary>
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <form action={saveMaintenance} className="flex flex-1 flex-wrap items-end gap-3">
                  <input type="hidden" name="id" value={t.id} /><input type="hidden" name="articleId" value={a.id} />
                  <L label="Aufgabe"><input name="name" defaultValue={t.name} className="input" /></L>
                  <L label="Intervall (Tage)"><input name="intervalDays" type="number" min={1} defaultValue={t.intervalDays} className="input !w-24" /></L>
                  <L label="Nächster Termin"><input name="nextDue" type="date" defaultValue={t.nextDue.toISOString().slice(0, 10)} className="input" /></L>
                  <L label="Gerät"><select name="unitId" defaultValue={t.unitId ?? ""} className="input"><option value="">alle</option>{a.units.map((u) => <option key={u.id} value={u.id}>{u.inventoryNo ?? u.serial ?? u.id.slice(-4)}</option>)}</select></L>
                  <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={t.active} className="size-4 accent-amber-500" />aktiv</label>
                  <SaveButton />
                </form>
                <form action={deleteMaintenance}><input type="hidden" name="id" value={t.id} /><button className="btn-ghost text-red-400">×</button></form>
              </div>
            </details>
          </Card>
        );
      })}
      <Card>
        <NewTitle>Prüfintervall anlegen</NewTitle>
        <form action={saveMaintenance} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="articleId" value={a.id} />
          <L label="Aufgabe" className="min-w-48 flex-1"><input name="name" placeholder="z. B. Akku laden, DGUV V3, Firmware prüfen" className="input" required /></L>
          <L label="Intervall (Tage)">
            <input name="intervalDays" type="number" min={1} defaultValue={90} list="ff-intervals" className="input !w-28" />
            <datalist id="ff-intervals">{INTERVALS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</datalist>
          </L>
          <L label="Erster Termin (leer = heute + Intervall)"><input name="nextDue" type="date" className="input" /></L>
          {a.units.length > 0 && <L label="Gerät"><select name="unitId" className="input"><option value="">alle</option>{a.units.map((u) => <option key={u.id} value={u.id}>{u.inventoryNo ?? u.serial ?? u.id.slice(-4)}</option>)}</select></L>}
          <SaveButton label="Hinzufügen" />
        </form>
      </Card>

      <h2 className="pt-4 text-lg font-semibold">Verwendung</h2>
      <Card>
        <div className="space-y-1 text-sm">
          <div><span className="text-neutral-500">Anlagen:</span> {a.rigItems.map((r) => <Link key={r.id} href={`/backoffice/anlagen/${r.rigId}`} className="mr-2 text-amber-400">{r.rig.name} ({r.quantity}×)</Link>)}{a.rigItems.length === 0 && "–"}</div>
          <div><span className="text-neutral-500">Add-ons:</span> {a.addonItems.map((r) => `${r.addon.name} (${r.quantity}×)`).join(", ") || "–"}</div>
          <div><span className="text-neutral-500">Letzte Jobs:</span> {a.materialItems.map((m) => <Link key={m.id} href={`/backoffice/anfragen/${m.bookingId}`} className="mr-2 text-amber-400">#{m.booking.number} {m.booking.eventName}</Link>)}{a.materialItems.length === 0 && "–"}</div>
        </div>
      </Card>
      <form action={deleteArticle} className="pt-4"><input type="hidden" name="id" value={a.id} /><button className="btn-ghost !border-red-900 text-red-400">Artikel löschen (wird bei Verwendung nur deaktiviert)</button></form>
    </Page>
  );
}
