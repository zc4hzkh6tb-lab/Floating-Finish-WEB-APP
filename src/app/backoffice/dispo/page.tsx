import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { categoryTree } from "@/lib/articles";
import { STATUS_LABEL } from "@/lib/labels";
import { countedPositions, PHYSICAL, stockLevels } from "@/lib/stock";
import { deleteBoard, saveBoard } from "./actions";
import { Filters } from "../Filters";
import { Card, L, NewTitle, Page, SaveButton } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dispo" };

type SP = { board?: string; von?: string; tage?: string; team?: string; ort?: string; nur?: string; q?: string; edit?: string };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export default async function DispoPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { user } = await requireArea("material");
  const sp = await searchParams;
  const now = new Date();
  const start = sp.von ? new Date(sp.von + "T00:00:00Z") : new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const days = [14, 28, 56, 91].includes(Number(sp.tage)) ? Number(sp.tage) : 28;
  const end = addDays(start, days);
  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));

  const [boards, tree, articles, teams, allPositions, levels] = await Promise.all([
    prisma.dispoBoard.findMany({ where: { OR: [{ ownerId: null }, { ownerId: user.id }] }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    categoryTree(),
    prisma.article.findMany({ where: { active: true, ...PHYSICAL }, orderBy: { number: "asc" } }),
    prisma.crewTeam.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.jobPosition.findMany({
      where: { kind: "ARTICLE", articleId: { not: null }, staffRequestId: null, booking: { status: { not: "ABGESAGT" }, days: { some: { date: { gte: start, lt: end } } } } },
      select: { id: true, parentId: true, bundleChild: true, articleId: true, quantity: true, rentIn: true, fromSiteId: true, rentStatus: true, supplier: { select: { name: true } }, booking: { select: { id: true, number: true, eventName: true, status: true, teamId: true, team: { select: { name: true, color: true, siteId: true } }, days: { select: { date: true } } } } },
    }),
    stockLevels(),
  ]);
  const site = levels.sites.find((s) => s.id === sp.ort) ?? null;
  const positions = countedPositions(allPositions, levels.articles).filter((p) => !site || (p.fromSiteId ?? p.booking.team?.siteId) === site.id);
  const board = boards.find((b) => b.id === sp.board) ?? null;

  // Artikel des Boards: gewählte Artikel plus alle Artikel in gewählten Kategorien (mit Unterkategorien)
  const inCats = new Set<string>();
  const addCat = (id: string) => { inCats.add(id); tree.byId.get(id)?.children.forEach((c) => addCat(c.id)); };
  board?.categoryIds.forEach(addCat);
  let rows = articles.filter((a) => !board || board.articleIds.includes(a.id) || (a.categoryId && inCats.has(a.categoryId)));
  if (sp.q) rows = rows.filter((a) => `${a.number ?? ""} ${a.name}`.toLowerCase().includes(sp.q!.toLowerCase()));

  // Bedarf je Artikel und Tag
  type Use = { own: number; rent: number; rentOpen: number; jobs: { id: string; number: number; name: string; qty: number; rent: boolean; rentInfo?: string; team?: { name: string; color: string } | null; status: string; teamId: string | null }[] };
  const grid = new Map<string, Map<string, Use>>();
  for (const p of positions) {
    for (const d of p.booking.days) {
      if (d.date < start || d.date >= end) continue;
      const k = iso(d.date);
      const byDay = grid.get(p.articleId!) ?? new Map<string, Use>();
      const u = byDay.get(k) ?? { own: 0, rent: 0, rentOpen: 0, jobs: [] };
      if (p.rentIn) { u.rent += p.quantity; if (p.rentStatus !== "BESTAETIGT") u.rentOpen += p.quantity; } else u.own += p.quantity;
      u.jobs.push({ id: p.booking.id, number: p.booking.number, name: p.booking.eventName, qty: p.quantity, rent: p.rentIn, rentInfo: p.rentIn ? `${p.supplier?.name ?? "Lieferant offen"}, ${p.rentStatus === "BESTAETIGT" ? "bestätigt" : p.rentStatus === "ANGEFRAGT" ? "angefragt" : p.rentStatus === "ABGESAGT" ? "abgesagt" : "noch nicht angefragt"}` : undefined, team: p.booking.team, status: STATUS_LABEL[p.booking.status], teamId: p.booking.teamId });
      byDay.set(k, u);
      grid.set(p.articleId!, byDay);
    }
  }
  const have = (a: (typeof articles)[number]) => (site ? levels.siteHave(a.id, site.id) : levels.stock.get(a.id)?.have ?? 0);
  if (site) rows = rows.filter((a) => (levels.isSpread(a.id) && have(a) > 0) || grid.has(a.id));
  const tied = (a: (typeof articles)[number]) => levels.stock.get(a.id)?.tied ?? 0;
  const short = (a: (typeof articles)[number]) => [...(grid.get(a.id)?.values() ?? [])].some((u) => u.own > have(a));
  if (sp.team) rows = rows.filter((a) => [...(grid.get(a.id)?.values() ?? [])].some((u) => u.jobs.some((j) => j.teamId === sp.team)));
  if (sp.nur === "engpass") rows = rows.filter(short);
  else if (sp.nur === "belegt") rows = rows.filter((a) => grid.has(a.id));
  const shortCount = articles.filter(short).length;

  const link = (p: Partial<SP>) => `?${new URLSearchParams(Object.entries({ board: sp.board, von: sp.von, tage: sp.tage, team: sp.team, ort: sp.ort, nur: sp.nur, q: sp.q, ...p }).filter(([, v]) => v) as [string, string][])}`;
  const chip = (a: boolean) => `rounded-full border px-3 py-1 text-sm ${a ? "border-amber-500 bg-amber-500 font-semibold text-black" : "border-neutral-700 text-neutral-300 hover:border-neutral-500"}`;
  const editing = sp.edit ? (sp.edit === "neu" ? null : boards.find((b) => b.id === sp.edit) ?? null) : undefined;

  return (
    <Page title="Material-Dispo" intro="Wer braucht wann welches Material? Grün = frei, gelb = teilweise belegt, rot = überbucht. Farbige Striche zeigen das Kamerateam des Jobs, schraffiert = Zumiete (zählt nicht gegen den eigenen Bestand).">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={link({ board: undefined })} className={chip(!board)}>Alle Artikel</Link>
        {boards.map((b) => <Link key={b.id} href={link({ board: b.id })} className={chip(board?.id === b.id)}>★ {b.name}{b.ownerId && <span className="ml-1 text-xs opacity-60">(privat)</span>}</Link>)}
        <Link href={link({ edit: "neu" })} className="rounded-full border border-dashed border-neutral-600 px-3 py-1 text-sm text-neutral-400 hover:text-white">＋ Board</Link>
        {board && <Link href={link({ edit: board.id })} className="text-xs text-neutral-400 hover:text-white">Board bearbeiten</Link>}
      </div>

      {editing !== undefined && (
        <Card>
          <NewTitle>{editing ? `Board „${editing.name}“ bearbeiten` : "Neues Board"}</NewTitle>
          <form action={saveBoard} className="space-y-3">
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <div className="flex flex-wrap items-end gap-3">
              <L label="Name" className="min-w-48 flex-1"><input name="name" defaultValue={editing?.name ?? ""} placeholder="z. B. Kameras" className="input" required /></L>
              <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={editing?.sortOrder ?? 0} className="input !w-24" /></L>
              <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="private" defaultChecked={!!editing?.ownerId} className="size-4 accent-amber-500" />nur für mich</label>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <div className="mb-1 text-xs text-neutral-400">Ganze Kategorien (inkl. Unterkategorien)</div>
                <div className="max-h-72 space-y-0.5 overflow-auto rounded-lg border border-neutral-800 p-2 text-sm">
                  {tree.flat.map((c) => (
                    <label key={c.id} className="flex items-center gap-2" style={{ paddingLeft: (c.path.split(" › ").length - 1) * 16 }}>
                      <input type="checkbox" name="categoryIds" value={c.id} defaultChecked={editing?.categoryIds.includes(c.id)} className="size-4 accent-amber-500" />{c.name}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs text-neutral-400">Einzelne Artikel</div>
                <div className="max-h-72 space-y-0.5 overflow-auto rounded-lg border border-neutral-800 p-2 text-sm">
                  {articles.map((a) => (
                    <label key={a.id} className="flex items-center gap-2">
                      <input type="checkbox" name="articleIds" value={a.id} defaultChecked={editing?.articleIds.includes(a.id)} className="size-4 accent-amber-500" />
                      <span className="font-mono text-xs text-neutral-500">{a.number}</span>{a.name}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3"><SaveButton /><Link href={link({ edit: undefined })} className="text-sm text-neutral-400">abbrechen</Link></div>
          </form>
          {editing && <form action={deleteBoard} className="mt-2"><input type="hidden" name="id" value={editing.id} /><button className="text-xs text-red-400">Board löschen</button></form>}
        </Card>
      )}

      <Filters className="flex flex-wrap items-center gap-2 text-sm" submit="Anzeigen" active={[sp.team, sp.ort, sp.nur].filter(Boolean).length} search={<input name="q" type="search" defaultValue={sp.q} placeholder="Artikel suchen" aria-label="Artikel suchen" className="input min-w-0 max-lg:flex-1 lg:!w-48" />}>
        {sp.board && <input type="hidden" name="board" value={sp.board} />}
        <input type="date" name="von" defaultValue={iso(start)} className="input !w-auto" />
        <select name="tage" defaultValue={String(days)} className="input !w-auto"><option value="14">2 Wochen</option><option value="28">4 Wochen</option><option value="56">8 Wochen</option><option value="91">3 Monate</option></select>
        <select name="team" defaultValue={sp.team ?? ""} className="input !w-auto"><option value="">alle Teams</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        {levels.sites.length > 0 && <select name="ort" defaultValue={sp.ort ?? ""} aria-label="Lagerort" className="input !w-auto"><option value="">alle Lagerorte</option>{levels.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
        <select name="nur" defaultValue={sp.nur ?? ""} className="input !w-auto"><option value="">alle Artikel</option><option value="belegt">nur belegte</option><option value="engpass">nur Engpässe</option></select>
      </Filters>
        <div className="flex justify-end gap-1">
          <Link href={link({ von: iso(addDays(start, -7)) })} className="btn-ghost !py-1.5">‹ Woche</Link>
          <Link href={link({ von: undefined })} className="btn-ghost !py-1.5">Heute</Link>
          <Link href={link({ von: iso(addDays(start, 7)) })} className="btn-ghost !py-1.5">Woche ›</Link>
        </div>
      {shortCount > 0 && <p className="rounded-lg border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">⚠ {shortCount} Artikel sind im Zeitraum überbucht. <Link href={link({ nur: "engpass" })} className="underline">nur Engpässe zeigen</Link></p>}

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="border-collapse text-xs [&_:is(td,th):first-child]:max-lg:max-w-32">
          <thead className="bg-neutral-900 text-neutral-400">
            <tr>
              <th className="sticky left-0 z-10 min-w-32 bg-neutral-900 lg:min-w-56 p-2 text-left">Artikel</th>
              <th className="p-2 text-right">Bestand</th>
              {dates.map((d) => {
                const we = d.getUTCDay() === 0 || d.getUTCDay() === 6;
                return (
                  <th key={iso(d)} className={`w-9 min-w-9 border-l border-neutral-800 p-1 text-center font-normal ${we ? "bg-neutral-800/60 text-neutral-200" : ""}`}>
                    <div>{d.toLocaleDateString("de-DE", { weekday: "short", timeZone: "UTC" }).slice(0, 2)}</div>
                    <div className="font-semibold">{d.getUTCDate()}.{d.getUTCMonth() + 1}.</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const h = have(a);
              const byDay = grid.get(a.id);
              return (
                <tr key={a.id} className="border-t border-neutral-800">
                  <td className="sticky left-0 z-10 bg-neutral-950 p-2"><Link href={`/backoffice/inventar/${a.id}`} className="hover:text-amber-300"><span className="font-mono text-neutral-500">{a.number}</span> {a.name}</Link></td>
                  <td className="p-2 text-right">{h}{tied(a) > 0 && <div className="whitespace-nowrap text-[10px] text-neutral-500" title="Fest in Einheiten verbaut, nicht einzeln buchbar">+{tied(a)} fest</div>}</td>
                  {dates.map((d) => {
                    const u = byDay?.get(iso(d));
                    const we = d.getUTCDay() === 0 || d.getUTCDay() === 6;
                    if (!u) return <td key={iso(d)} className={`border-l border-neutral-800 ${we ? "bg-neutral-900/60" : ""}`} />;
                    const over = u.own > h;
                    const bg = over ? "bg-red-600/60 text-white" : u.own === 0 ? "bg-sky-900/40" : u.own === h ? "bg-amber-600/50" : "bg-emerald-700/40";
                    const title = `${d.toLocaleDateString("de-DE", { timeZone: "UTC" })}: ${u.own} von ${h} belegt${u.rent ? `, ${u.rent} Zumiete` : ""}\n` + u.jobs.map((j) => `#${j.number} ${j.name}: ${j.qty}${j.rent ? ` (Zumiete: ${j.rentInfo})` : ""} · ${j.status}${j.team ? ` · ${j.team.name}` : ""}`).join("\n");
                    const jobIds = [...new Set(u.jobs.map((j) => j.id))];
                    const content = (
                      <>
                        <div className="flex h-1 gap-px">{u.jobs.slice(0, 4).map((j, i) => <span key={i} className="flex-1" style={{ background: j.team?.color ?? "#737373" }} />)}</div>
                        <div className="py-1 text-center font-semibold">{u.own || ""}{u.rent ? <span className={u.rentOpen ? "text-amber-300" : "text-sky-200"}>{u.own ? "+" : ""}{u.rent}Z{u.rentOpen ? "?" : "✓"}</span> : null}</div>
                      </>
                    );
                    return (
                      <td key={iso(d)} title={title} className={`border-l border-neutral-800 p-0 ${bg}`} style={u.rent && !u.own ? { backgroundImage: "repeating-linear-gradient(45deg, transparent 0 4px, rgba(255,255,255,.12) 4px 8px)" } : undefined}>
                        {jobIds.length === 1 ? <Link href={`/backoffice/anfragen/${jobIds[0]}?tab=positionen`} className="block">{content}</Link> : (
                          <>
                            <button type="button" popoverTarget={`d-${a.id}-${iso(d)}`} className="block w-full">{content}</button>
                            <div id={`d-${a.id}-${iso(d)}`} popover="auto" className="m-auto w-80 max-w-[90vw] rounded-xl border border-neutral-700 bg-neutral-900 p-4 text-sm text-neutral-100 backdrop:bg-black/60">
                              <div className="font-semibold">{a.name}</div>
                              <div className="mb-2 text-xs text-neutral-400">{d.toLocaleDateString("de-DE", { timeZone: "UTC" })}: {u.own} von {h} belegt{u.rent ? `, ${u.rent} Zumiete` : ""}</div>
                              {u.jobs.map((j, i) => <Link key={i} href={`/backoffice/anfragen/${j.id}?tab=positionen`} className="block border-t border-neutral-800 py-2 text-amber-400">#{j.number} {j.name}: {j.qty}{j.rent ? " (Zumiete)" : ""}</Link>)}
                            </div>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={days + 2} className="p-6 text-center text-neutral-500">Keine Artikel in dieser Ansicht.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-neutral-400">
        <span><span className="mr-1 inline-block size-3 bg-emerald-700/60 align-middle" />teilweise belegt</span>
        <span><span className="mr-1 inline-block size-3 bg-amber-600/60 align-middle" />voll belegt</span>
        <span><span className="mr-1 inline-block size-3 bg-red-600/70 align-middle" />überbucht</span>
        <span><span className="mr-1 inline-block size-3 bg-sky-900/60 align-middle" />nur Zumiete (Z✓ bestätigt, <span className="text-amber-300">Z?</span> angefragt/offen)</span>
        {teams.map((t) => <span key={t.id}><span className="mr-1 inline-block h-1 w-4 align-middle" style={{ background: t.color }} />{t.name}</span>)}
        <span>Eine Zelle öffnet den Job, bei mehreren Jobs eine Auswahl.</span>
      </div>
    </Page>
  );
}
