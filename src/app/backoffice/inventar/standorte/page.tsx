import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { categoryTree } from "@/lib/articles";
import { PHYSICAL, stockLevels } from "@/lib/stock";
import { deleteSite, saveSite } from "../../site-actions";
import { Card, L, NewTitle, Page, SaveButton } from "../../ui";
import { Distribution } from "./Distribution";

export const dynamic = "force-dynamic";
export const metadata = { title: "Standorte & Verteilung" };

export default async function SitesPage() {
  const { level } = await requireArea("material");
  const [sites, teams, articles, levels, tree] = await Promise.all([
    prisma.site.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { teams: true, stock: { select: { quantity: true } } } }),
    prisma.crewTeam.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { site: true } }),
    prisma.article.findMany({ where: { active: true, ...PHYSICAL }, orderBy: [{ number: "asc" }, { name: "asc" }], select: { id: true, number: true, name: true, categoryId: true, bundleFixed: true } }),
    stockLevels(),
    categoryTree(),
  ]);
  const readOnly = level === "VIEW";
  const sub = (id: string): string[] => [id, ...(tree.byId.get(id)?.children.flatMap((c) => sub(c.id)) ?? [])];
  const fields = (s?: (typeof sites)[number]) => (
    <>
      <L label="Name"><input name="name" defaultValue={s?.name} className="input" placeholder="z. B. Lager Süd" required /></L>
      <L label="Straße"><input name="street" defaultValue={s?.street ?? ""} className="input" /></L>
      <L label="PLZ"><input name="zip" defaultValue={s?.zip ?? ""} className="input" /></L>
      <L label="Ort"><input name="city" defaultValue={s?.city ?? ""} className="input" /></L>
      <L label="Notizen" className="sm:col-span-3"><input name="notes" defaultValue={s?.notes ?? ""} className="input" /></L>
      <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={s?.sortOrder ?? sites.length} className="input" /></L>
      <fieldset className="sm:col-span-4">
        <legend className="mb-1 text-xs text-neutral-400">Teams, die aus diesem Bestand arbeiten</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {teams.map((t) => <label key={t.id} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="teams" value={t.id} defaultChecked={!!s && t.siteId === s.id} className="size-4 accent-amber-500" />{t.name}{t.site && t.siteId !== s?.id && <span className="text-xs text-neutral-500">(bisher {t.site.name})</span>}</label>)}
          {teams.length === 0 && <span className="text-sm text-neutral-500">Noch keine Teams angelegt.</span>}
        </div>
      </fieldset>
    </>
  );
  return (
    <Page title="Standorte & Verteilung" intro="Hier legst du fest, welches Material wo liegt. Bekommt ein Job ein Team, stehen dort nur noch die Geräte von dessen Standort zur Auswahl. Artikel ohne Verteilung bleiben für alle Teams verfügbar." actions={<Link href="/backoffice/inventar/platzhalter" className="btn-ghost">Platzhalter-Geräte</Link>}>
      {sites.map((s) => (
        <Card key={s.id}>
          <details>
            <summary className="cursor-pointer font-semibold">{s.name}<span className="ml-2 text-sm font-normal text-neutral-400">{[s.city, s.teams.map((t) => t.name).join(", ") || "noch kein Team", `${s.stock.length} Artikel`].filter(Boolean).join(" · ")}</span></summary>
            <form action={saveSite} className="mt-3 grid gap-3 sm:grid-cols-4"><input type="hidden" name="id" value={s.id} />{fields(s)}{!readOnly && <div><SaveButton /></div>}</form>
            {!readOnly && <form action={deleteSite} className="mt-3"><input type="hidden" name="id" value={s.id} /><button className="text-sm text-red-400">Standort löschen (der Bestand gilt dann als nicht verteilt)</button></form>}
          </details>
        </Card>
      ))}
      {!readOnly && (
        <Card>
          <details open={sites.length === 0}>
            <summary className="cursor-pointer"><span className="font-semibold text-amber-400">Neuer Standort</span></summary>
            <form action={saveSite} className="mt-3 grid gap-3 sm:grid-cols-4">{fields()}<div><SaveButton label="Anlegen" /></div></form>
          </details>
        </Card>
      )}
      <div className="pt-4"><NewTitle>Bestand verteilen</NewTitle>
        {sites.length === 0 ? <p className="text-sm text-neutral-400">Lege zuerst mindestens einen Standort an.</p> : (
          <>
            <p className="mb-3 text-sm text-neutral-400">Teile, die fest in einem Koffer stecken, liegen dort, wo der Koffer liegt. Lose Sets ergeben sich aus ihren Teilen.</p>
            <Distribution
              readOnly={readOnly}
              sites={sites.map((s) => ({ id: s.id, name: s.name }))}
              cats={tree.flat.map((c) => ({ id: c.id, path: c.path, ids: sub(c.id) }))}
              rows={articles.map((a) => ({ id: a.id, number: a.number, name: a.name, categoryId: a.categoryId, fixed: a.bundleFixed, total: levels.stock.get(a.id)?.toSpread ?? 0, at: Object.fromEntries(levels.spread.get(a.id) ?? []) }))}
            />
          </>
        )}
      </div>
    </Page>
  );
}
