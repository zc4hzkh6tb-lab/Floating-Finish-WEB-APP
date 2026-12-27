import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { TIME_ANCHORS } from "@/lib/eventTemplates";
import { requireArea } from "@/lib/gate";
import { blockedAddons, jobFitInclude, jobRig } from "@/lib/addonFit";
import { Back, Card, DeleteButton, L, Page, SaveButton } from "../../ui";
import { deleteEventTemplate, deleteTemplateItem, deleteTemplateTime, duplicateEventTemplate, saveEventTemplate, saveTemplateItem, saveTemplateTime } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Event-Vorlage" };

function Checks({ name, options, selected, empty }: { name: string; options: { id: string; name: string }[]; selected: { id: string }[]; empty: React.ReactNode }) {
  if (!options.length) return <p className="text-sm text-neutral-500">{empty}</p>;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      {options.map((o) => (
        <label key={o.id} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name={name} value={o.id} defaultChecked={selected.some((s) => s.id === o.id)} className="size-4 accent-amber-500" />{o.name}</label>
      ))}
    </div>
  );
}

export default async function EventTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  await requireArea("plaene");
  const { id } = await params;
  const [t, rigs, packages, categories, checklists, plans, articles] = await Promise.all([
    prisma.eventTemplate.findUnique({ where: { id }, include: { addons: true, checklists: true, plans: true, times: true, rig: jobFitInclude.eventTemplate.select.rig, package: jobFitInclude.package, items: { include: { article: true }, orderBy: { article: { name: "asc" } } } } }),
    prisma.rig.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.package.findMany({ orderBy: { sortOrder: "asc" }, include: { rig: true } }),
    prisma.addonCategory.findMany({ orderBy: { sortOrder: "asc" }, include: { addons: { orderBy: { sortOrder: "asc" } } } }),
    prisma.checklistTemplate.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.plan.findMany({ where: { OR: [{ bookingId: null }, { eventTemplates: { some: { id } } }] }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.article.findMany({ where: { active: true }, orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }], include: { category: true } }),
  ]);
  if (!t) notFound();
  const blocked = blockedAddons(t.package, jobRig({ package: t.package, packageId: t.packageId, eventTemplate: t }));
  const unfit = t.addons.filter((a) => blocked.has(a.id));
  const anchorRank = Object.keys(TIME_ANCHORS);
  const times = [...t.times].sort((a, b) => anchorRank.indexOf(a.anchor) - anchorRank.indexOf(b.anchor) || a.dayOffset - b.dayOffset || a.time.localeCompare(b.time));
  // Inaktives nur zeigen, wenn es in der Vorlage schon gewählt ist
  const usable = <T extends { id: string; active: boolean }>(list: T[], sel: { id: string }[]) => list.filter((x) => x.active || sel.some((s) => s.id === x.id));
  const hidden = <input type="hidden" name="id" value={t.id} />;
  const timeFields = (x?: (typeof times)[number]) => (
    <>
      <input name="label" defaultValue={x?.label} placeholder="z. B. Aufbau" list="ff-template-time-labels" aria-label="Bezeichnung" className="input !w-36 !py-1" required />
      <input name="dayOffset" type="number" defaultValue={x?.dayOffset ?? 0} aria-label="Tage davor (minus) oder danach" title="-1 = einen Tag davor, 1 = einen Tag danach" className="input !w-20 !py-1" />
      <span className="text-xs text-neutral-400">Tage ab</span>
      <select name="anchor" defaultValue={x?.anchor ?? "START"} aria-label="Bezugstag" className="input !w-auto !py-1">{Object.entries(TIME_ANCHORS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <input name="time" type="time" defaultValue={x?.time} aria-label="Beginn" className="input !w-28 !py-1" required />
      <input name="endTime" type="time" defaultValue={x?.endTime ?? ""} aria-label="Ende (optional)" title="Ende (optional)" className="input !w-28 !py-1" />
      <input name="note" defaultValue={x?.note ?? ""} placeholder="Notiz" className="input !w-40 !py-1" />
    </>
  );
  return (
    <Page
      title={t.name}
      intro={<Back href="/backoffice/vorlagen" label="Event-Vorlagen" />}
      actions={<><form action={duplicateEventTemplate}>{hidden}<button className="btn-ghost">Kopieren</button></form><DeleteButton action={deleteEventTemplate} id={t.id} /></>}
    >
      <form action={saveEventTemplate} className="space-y-4">
        {hidden}
        <Card title="Grunddaten">
          <div className="grid gap-3 sm:grid-cols-4">
            <L label="Name" className="sm:col-span-3"><input name="name" defaultValue={t.name} className="input" required /></L>
            <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={t.sortOrder} className="input" /></L>
            <L label="Anlage (bestimmt das Material)" className="sm:col-span-2"><select name="rigId" defaultValue={t.rigId ?? ""} className="input"><option value="">Anlage des Pakets</option>{usable(rigs, t.rigId ? [{ id: t.rigId }] : []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></L>
            <L label="Paket (bestimmt den Preis)" className="sm:col-span-2"><select name="packageId" defaultValue={t.packageId ?? ""} className="input"><option value="">kein Paket / individuell</option>{usable(packages, t.packageId ? [{ id: t.packageId }] : []).map((p) => <option key={p.id} value={p.id}>{p.name}{p.rig ? ` (${p.rig.name})` : ""}</option>)}</select></L>
            <L label="Perspektiven"><input name="perspectives" type="number" min={0} defaultValue={t.perspectives ?? ""} className="input" /></L>
            <L label="Sprecher"><input name="speakers" type="number" min={0} defaultValue={t.speakers ?? ""} className="input" /></L>
            <L label="Notiz (intern)" className="sm:col-span-2"><input name="description" defaultValue={t.description ?? ""} className="input" /></L>
          </div>
        </Card>
        <Card title="Add-ons">
          {unfit.length > 0 && <p className="mb-3 text-sm text-red-400">Passt nicht zur gewählten Anlage oder zum Paket und wird im Job weggelassen: {unfit.map((a) => a.name).join(", ")}</p>}
          <div className="space-y-3">
            {categories.map((c) => ({ ...c, addons: usable(c.addons, t.addons) })).filter((c) => c.addons.length).map((c) => (
              <div key={c.id}><div className="mb-1 text-xs text-neutral-500">{c.name}</div><Checks name="addonIds" options={c.addons.map((a) => (blocked.has(a.id) ? { ...a, name: `${a.name} (passt nicht)` } : a))} selected={t.addons} empty="" /></div>
            ))}
          </div>
        </Card>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Checklisten"><Checks name="checklistIds" options={usable(checklists, t.checklists)} selected={t.checklists} empty={<>Noch keine <Link href="/backoffice/daten/checklisten" className="text-amber-400">Checklisten-Vorlagen</Link> angelegt.</>} /></Card>
          <Card title="Pläne"><Checks name="planIds" options={plans} selected={t.plans} empty={<>Noch keine <Link href="/backoffice/plaene" className="text-amber-400">Plan-Vorlagen</Link> angelegt.</>} /></Card>
        </div>
        <div className="flex items-center gap-4">
          <SaveButton label="Vorlage speichern" />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={t.active} className="size-4 accent-amber-500" />im Job auswählbar</label>
        </div>
      </form>
      <Card title="Zeiten für das Team">
        <p className="mb-2 text-xs text-neutral-400">Werden im Job auf die echten Veranstaltungstage umgerechnet. „-1 Tage ab erster VA-Tag“ ist der Vortag.</p>
        {times.map((x) => (
          <div key={x.id} className="flex flex-wrap items-center gap-2 py-0.5">
            <form action={saveTemplateTime} className="flex flex-wrap items-center gap-2">{hidden}<input type="hidden" name="timeId" value={x.id} />{timeFields(x)}<button className="text-xs text-amber-400">speichern</button></form>
            <form action={deleteTemplateTime}>{hidden}<input type="hidden" name="timeId" value={x.id} /><button className="text-xs text-red-400" aria-label={`${x.label} löschen`}>×</button></form>
          </div>
        ))}
        <form key={times.length} action={saveTemplateTime} className="mt-1 flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-2">{hidden}{timeFields()}<button className="btn-ghost !py-1">+ Zeit</button></form>
        <datalist id="ff-template-time-labels">{["Treffpunkt Lager", "Abfahrt", "Ankunft", "Aufbau", "Soundcheck", "Start Stream", "Ende", "Abbau"].map((x) => <option key={x} value={x} />)}</datalist>
      </Card>
      <Card title="Zusatzmaterial">
        <p className="mb-2 text-xs text-neutral-400">Nur was über die Anlage und die Add-ons hinaus mitkommt. Das Material der Anlage pflegst du unter <Link href="/backoffice/anlagen" className="text-amber-400">Anlagen</Link>.</p>
        {t.items.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-2 py-0.5 text-sm">
            <form action={saveTemplateItem} className="flex flex-1 items-center gap-2">{hidden}<input type="hidden" name="articleId" value={i.articleId} /><input name="quantity" type="number" min={1} defaultValue={i.quantity} aria-label={`Menge ${i.article.name}`} className="input !w-20 !py-1" /><span className="flex-1">{i.article.name}</span><button className="text-xs text-amber-400">speichern</button></form>
            <form action={deleteTemplateItem}>{hidden}<input type="hidden" name="itemId" value={i.id} /><button className="text-xs text-red-400" aria-label={`${i.article.name} entfernen`}>×</button></form>
          </div>
        ))}
        <form key={t.items.length} action={saveTemplateItem} className="mt-1 flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-2">
          {hidden}
          <select name="articleId" className="input !w-auto min-w-64 flex-1" defaultValue="" required><option value="">Artikel wählen …</option>{articles.filter((a) => !t.items.some((i) => i.articleId === a.id)).map((a) => <option key={a.id} value={a.id}>{a.category ? `${a.category.name}: ` : ""}{a.name}</option>)}</select>
          <input name="quantity" type="number" min={1} defaultValue={1} aria-label="Menge" className="input !w-20" />
          <button className="btn-ghost">Hinzufügen</button>
        </form>
      </Card>
    </Page>
  );
}
