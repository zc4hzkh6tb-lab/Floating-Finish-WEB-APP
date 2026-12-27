"use client";

import { useMemo, useState, useTransition } from "react";
import { BLOCKS, POS_KINDS, posTotal, type Pos, type PosKind } from "@/lib/positions";
import { inFixedUnit, setKind } from "@/lib/sets";
import { addPositions, deletePositions, borrowFromSite, importRequest, matchTeamDevices, saveTree, updatePosition, type NewPos } from "../../position-actions";

export type CatalogCat = { id: string; name: string; parentId: string | null };
export type CatalogArticle = { id: string; number: string | null; name: string; categoryId: string | null; rentalPrice: number | null; unit: string; quantity: number; internalName?: string | null; isBundle?: boolean; bundleFixed?: boolean; placeholder?: boolean; standsForId?: string | null; crewPositionId?: string | null };

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const DRAG = "application/x-ff-pos";
type DragData = { t: "article"; id: string } | { t: "block"; kind: PosKind } | { t: "row"; id: string };

/** Positionen eines Jobs: links Artikelbaum und Bausteine, rechts die Positionsliste. Ziehen oder Klicken fügt ein. */
export function PositionsEditor({ bookingId, initial, cats, articles: allArticles, readOnly, avail, discountLimit = null, packing = false, bringers = {} }: { bringers?: Record<string, string>; bookingId: string; initial: Pos[]; cats: CatalogCat[]; articles: CatalogArticle[]; readOnly?: boolean; avail: { have: Record<string, number>; other: Record<string, number>; tied: Record<string, number>; site: { id: string; name: string } | null; team: string | null; pool: string[] | null; unspread: string[]; elsewhere: { id: string; name: string; free: Record<string, number> }[] }; discountLimit?: number | null; packing?: boolean }) {
  const [rows, setRows] = useState<Pos[]>(initial);
  // Materialpool: zuerst nur, was am Standort des Teams liegt; ein anderer Standort lässt sich zum Zubuchen wählen
  const [sourceId, setSourceId] = useState("");
  const source = avail.elsewhere.find((s) => s.id === sourceId) ?? null;
  const articles = useMemo(() => {
    if (source) return allArticles.filter((a) => a.id in source.free);
    const pool = avail.pool ? new Set(avail.pool) : null;
    return pool ? allArticles.filter((a) => pool.has(a.id)) : allArticles;
  }, [allArticles, avail.pool, source]);
  const unspread = useMemo(() => new Set(avail.unspread), [avail.unspread]);
  const [notice, setNotice] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [catalog, setCatalog] = useState(false); // am Handy: Artikelliste aufgeklappt?
  const [added, setAdded] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Pos[]>) => start(async () => setRows(await fn()));

  const children = useMemo(() => {
    const m = new Map<string | null, CatalogCat[]>();
    cats.forEach((c) => m.set(c.parentId, [...(m.get(c.parentId) ?? []), c]));
    return m;
  }, [cats]);
  const artsIn = (catId: string | null) => articles.filter((a) => a.categoryId === catId);
  const countIn = (catId: string): number => artsIn(catId).length + (children.get(catId) ?? []).reduce((n, c) => n + countIn(c.id), 0);
  const hits = q.trim()
    ? articles.filter((a) => `${a.number ?? ""} ${a.name} ${a.internalName ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 80)
    : null;

  // Baumstruktur: Unterpositionen stehen direkt hinter ihrem Elternteil
  const byId = new Map(rows.map((r) => [r.id, r]));
  const level = (r: Pos) => { let n = 0; for (let p = r.parentId ? byId.get(r.parentId) : undefined; p && n < 10; p = p.parentId ? byId.get(p.parentId) : undefined) n++; return n; };
  const block = (list: Pos[], id: string) => {
    const i = list.findIndex((r) => r.id === id);
    const ids = new Set([id]);
    let j = i + 1;
    while (j < list.length && list[j].parentId && ids.has(list[j].parentId!)) { ids.add(list[j].id); j++; }
    return list.slice(i, j);
  };
  const commit = (next: Pos[]) => {
    setRows(next);
    run(() => saveTree(bookingId, next.map((r) => ({ id: r.id, parentId: r.parentId }))));
  };
  const canParent = (r: Pos) => r.kind !== "SUBTOTAL" && r.kind !== "NOTE";
  const indent = (r: Pos) => {
    const i = rows.findIndex((x) => x.id === r.id);
    for (let k = i - 1; k >= 0; k--) {
      if (rows[k].id === r.parentId) return; // kein älteres Geschwister
      if (rows[k].parentId === r.parentId) {
        if (!canParent(rows[k])) return;
        commit(rows.map((x) => (x.id === r.id ? { ...x, parentId: rows[k].id } : x)));
        return;
      }
    }
  };
  const outdent = (r: Pos) => {
    if (!r.parentId) return;
    const parent = byId.get(r.parentId)!;
    const moving = block(rows, r.id).map((x) => (x.id === r.id ? { ...x, parentId: parent.parentId } : x));
    const rest = rows.filter((x) => !moving.some((m) => m.id === x.id));
    const pb = block(rest, parent.id);
    const at = rest.findIndex((x) => x.id === pb[pb.length - 1].id) + 1;
    commit([...rest.slice(0, at), ...moving, ...rest.slice(at)]);
  };
  const target = selected.size === 1 ? rows.find((r) => selected.has(r.id) && canParent(r)) ?? null : null;

  const insert = (d: DragData, beforeId: string | null, asChild = false) => {
    if (readOnly) return;
    if (d.t === "row") {
      if (d.id === beforeId) return;
      const moving = block(rows, d.id);
      if (beforeId && moving.some((m) => m.id === beforeId)) return; // nicht in sich selbst
      const rest = rows.filter((r) => !moving.some((m) => m.id === r.id));
      const idx = beforeId ? rest.findIndex((r) => r.id === beforeId) : rest.length;
      const newParent = beforeId ? (rest[idx]?.parentId ?? null) : null;
      const moved = moving.map((m) => (m.id === d.id ? { ...m, parentId: newParent } : m));
      commit([...rest.slice(0, idx), ...moved, ...rest.slice(idx)]);
      return;
    }
    setAdded(d.t === "article" ? allArticles.find((a) => a.id === d.id)?.name ?? "Artikel" : POS_KINDS[d.kind].label);
    const item: NewPos = d.t === "article" ? { kind: "ARTICLE", articleId: d.id, fromSiteId: source?.id } : { kind: d.kind };
    if (asChild && target) run(() => addPositions(bookingId, [item], null, target.id));
    else run(() => addPositions(bookingId, [item], beforeId));
  };
  /** Ohne Ziehen (Handy): Zeile samt Unterpositionen vor das vorige Geschwister setzen. */
  const moveUp = (r: Pos) => {
    const i = rows.findIndex((x) => x.id === r.id);
    const prev = rows.slice(0, i).reverse().find((x) => x.parentId === r.parentId);
    if (!prev) return;
    const moving = block(rows, r.id);
    const rest = rows.filter((x) => !moving.includes(x));
    const at = rest.findIndex((x) => x.id === prev.id);
    commit([...rest.slice(0, at), ...moving, ...rest.slice(at)]);
  };
  const onDrop = (e: React.DragEvent, beforeId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(null);
    try {
      insert(JSON.parse(e.dataTransfer.getData(DRAG)) as DragData, beforeId);
    } catch {}
  };
  const dragStart = (d: DragData) => (e: React.DragEvent) => {
    e.dataTransfer.setData(DRAG, JSON.stringify(d));
    e.dataTransfer.effectAllowed = d.t === "row" ? "move" : "copy";
  };
  const patch = (id: string, p: Partial<Pos>) => {
    if (discountLimit != null && typeof p.discount === "number" && p.discount > discountLimit) setNotice(`Rabatt ${p.discount} % liegt über ${discountLimit} % und wurde dem Admin zur Freigabe geschickt. Bis dahin gilt der alte Rabatt.`);
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
    run(() => updatePosition(bookingId, id, p));
  };

  // Summen: Zwischensumme = Summe seit der letzten Zwischensumme
  let pos = 0;
  let running = 0;
  const numbers = new Map<string, string>();
  const childCount = new Map<string, number>();
  const view = rows.map((r) => {
    const def = POS_KINDS[r.kind as PosKind] ?? POS_KINDS.RENT_FREE;
    const total = posTotal(r);
    running += total;
    let sub: number | null = null;
    if (r.kind === "SUBTOTAL") {
      sub = running;
      running = 0;
    }
    let no: string | null = null;
    if (def.priced) {
      const pn = r.parentId ? numbers.get(r.parentId) : undefined;
      if (pn) { const k = (childCount.get(r.parentId!) ?? 0) + 1; childCount.set(r.parentId!, k); no = `${pn}.${k}`; }
      else no = String(++pos);
      numbers.set(r.id, no);
    }
    return { r, def, total, sub, no, lvl: level(r) };
  });
  const net = rows.reduce((n, r) => n + posTotal(r), 0);
  // Verfügbarkeit: eigener Bedarf je Artikel gegen Bestand minus Bedarf anderer Jobs an denselben Tagen
  // Material eines anderen Standorts zählt gegen den Bestand dort (Schlüssel „Artikel|Standort“)
  const ownNeed = new Map<string, number>();
  const lent = (r: Pos) => (r.fromSiteId ? avail.elsewhere.find((s) => s.id === r.fromSiteId) : undefined);
  const needKey = (r: Pos) => `${r.articleId}|${lent(r)?.id ?? ""}`;
  const kinds = new Map(allArticles.map((a) => [a.id, setKind(a)]));
  const placeholders = new Set(allArticles.filter((a) => a.placeholder).map((a) => a.id));
  // Platzhalter für Personen mit eigenem Material: besetzt wird über die Zusage, nicht über den Lagerort
  const crew = new Set(allArticles.filter((a) => a.crewPositionId).map((a) => a.id));
  const seatsLeft = (r: Pos) => r.quantity - new Set(rows.filter((c) => c.parentId === r.id && c.staffRequestId).map((c) => c.staffRequestId)).size;
  const vacant = rows.filter((r) => r.articleId && crew.has(r.articleId) && seatsLeft(r) > 0);
  const unfilled = rows.filter((r) => r.articleId && placeholders.has(r.articleId) && !crew.has(r.articleId) && !r.rentIn);
  const foreign = avail.site ? rows.filter((r) => r.placeholderId && r.articleId && !r.rentIn && !r.fromSiteId && !(avail.have[r.articleId] > 0)) : [];
  const isSet = (r: Pos) => !!r.articleId && kinds.get(r.articleId) === "loose"; // loses Set: gezählt werden die Teile
  const isUnit = (r: Pos) => !!r.articleId && kinds.get(r.articleId) === "fixed"; // feste Einheit: zählt selbst
  const locked = new Set(rows.filter((r) => inFixedUnit(r, byId, (id) => kinds.get(id) === "fixed")).map((r) => r.id));
  rows.forEach((r) => { if (r.kind === "ARTICLE" && r.articleId && !r.staffRequestId && !r.rentIn && !placeholders.has(r.articleId) && !isSet(r) && !locked.has(r.id)) { const k = needKey(r); ownNeed.set(k, (ownNeed.get(k) ?? 0) + r.quantity); } });
  const free = (key: string) => {
    const [id, siteId] = key.split("|");
    return siteId ? (avail.elsewhere.find((s) => s.id === siteId)?.free[id] ?? 0) : (avail.have[id] ?? 0) - (avail.other[id] ?? 0);
  };
  const artName = (id: string) => allArticles.find((a) => a.id === id)?.name ?? "?";
  const missing = [...ownNeed].filter(([k, n]) => n > free(k)).map(([k, n]) => {
    const [id, siteId] = k.split("|");
    return { key: k, id, siteId, n, free: free(k), name: artName(id), place: siteId ? avail.elsewhere.find((s) => s.id === siteId)?.name : avail.site && !unspread.has(id) ? avail.site.name : null };
  });
  /** Angebote zum Zubuchen von anderen Standorten: welches Gerät, woher, wie viele. */
  const offers = (devices: string[], need: number) => avail.elsewhere.flatMap((s) => devices.map((id) => ({ site: s, id, n: Math.min(need, (s.free[id] ?? 0) - (ownNeed.get(`${id}|${s.id}`) ?? 0)) }))).filter((o) => o.n > 0);
  const Borrow = ({ from, devices, need }: { from: string; devices: string[]; need: number }) => (
    <>
      {!readOnly && offers(devices, need).map((o) => (
        <button key={o.site.id + o.id} type="button" disabled={pending} onClick={() => run(() => borrowFromSite(bookingId, from, o.id, o.site.id, o.n))} className="ml-2 mt-1 rounded border border-emerald-700 px-2 py-0.5 text-xs text-emerald-200 hover:bg-emerald-900/40">
          ＋ {o.n.toLocaleString("de-DE")}× {devices.length > 1 || from !== o.id ? `${artName(o.id)} ` : ""}von {o.site.name}
        </button>
      ))}
    </>
  );

  const Tree = ({ parent, depth }: { parent: string | null; depth: number }) => (
    <>
      {(children.get(parent) ?? []).map((c) => {
        const isOpen = open.has(c.id);
        return (
          <div key={c.id}>
            <button
              type="button"
              onClick={() => setOpen((o) => { const n = new Set(o); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })}
              className="flex w-full items-center gap-1.5 rounded px-1 py-2.5 lg:py-1 text-left text-sm hover:bg-neutral-800"
              style={{ paddingLeft: 4 + depth * 14 }}
            >
              <span className="w-3 text-neutral-500">{isOpen ? "▾" : "▸"}</span>
              <span>{isOpen ? "📂" : "📁"}</span>
              <span className="flex-1">{c.name}</span>
              <span className="text-[10px] text-neutral-500">{countIn(c.id)}</span>
            </button>
            {isOpen && (
              <>
                <Tree parent={c.id} depth={depth + 1} />
                {artsIn(c.id).map((a) => <ArticleRow key={a.id} a={a} depth={depth + 1} />)}
              </>
            )}
          </div>
        );
      })}
    </>
  );
  const ArticleRow = ({ a, depth }: { a: CatalogArticle; depth: number }) => (
    <div
      draggable={!readOnly}
      onDragStart={dragStart({ t: "article", id: a.id })}
      onDoubleClick={() => insert({ t: "article", id: a.id }, null, true)}
      className="group flex cursor-grab items-center gap-1.5 rounded px-1 py-0.5 text-sm lg:text-xs hover:bg-neutral-800 active:cursor-grabbing"
      style={{ paddingLeft: 22 + depth * 14 }}
      title="In die Positionen ziehen oder doppelklicken"
    >
      <span className="w-10 shrink-0 font-mono text-[10px] text-neutral-500">{a.number}</span>
      <span className="flex-1">{a.name}{avail.site && unspread.has(a.id) && <span className="ml-1 text-[9px] text-neutral-500" title="Noch keinem Lagerort zugewiesen, steht allen Teams zur Verfügung">nicht verteilt</span>}</span>
      <span className="text-[10px] text-neutral-600" title={source ? `Frei bei ${source.name} an den VA-Tagen` : setKind(a) === "loose" ? "So oft aus dem Bestand möglich" : "Einzeln buchbarer Bestand"}>{a.crewPositionId ? "" : source ? source.free[a.id] : (avail.have[a.id] ?? a.quantity)}</span>
      {a.placeholder && <span className="rounded bg-emerald-900/60 px-1 text-[9px] text-emerald-200" title={a.crewPositionId ? "Das Material kommt mit der Person, die zusagt" : "Wird mit einem Gerät vom Lagerort des Teams besetzt"}>{a.crewPositionId ? "Person" : "Platzhalter"}</span>}
      {a.isBundle && <span className={`rounded px-1 text-[9px] ${a.bundleFixed ? "bg-sky-900/60 text-sky-200" : "bg-violet-900/60 text-violet-200"}`}>{a.bundleFixed ? "Einheit" : "Set"}</span>}
      {!readOnly && <button type="button" onClick={() => insert({ t: "article", id: a.id }, null, true)} aria-label={`${a.name} hinzufügen`} className="rounded px-1 text-amber-400 lg:opacity-0 lg:group-hover:opacity-100 max-lg:size-10 max-lg:text-xl">＋</button>}
    </div>
  );

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      {!readOnly && (
        <button type="button" onClick={() => setCatalog(!catalog)} aria-expanded={catalog} className={`lg:hidden ${catalog ? "btn-ghost" : "btn-primary"}`}>{catalog ? "Fertig, zurück zur Liste" : "＋ Artikel oder Baustein hinzufügen"}</button>
      )}
      {!readOnly && (
        <aside className={`${catalog ? "" : "hidden lg:block"} shrink-0 space-y-3 lg:sticky lg:top-12 lg:max-h-[calc(100vh-4rem)] lg:w-80 lg:overflow-y-auto`}>
          {catalog && added && <p role="status" className="sticky top-12 z-10 rounded-lg border border-emerald-700 bg-emerald-950 px-3 py-2 text-sm text-emerald-200 lg:hidden">✓ {added} hinzugefügt</p>}
          <div className="rounded-xl border border-neutral-800 p-2">
            <div className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Bausteine</div>
            <div className="grid grid-cols-2 gap-1">
              {BLOCKS.map((k) => (
                <div key={k} draggable onDragStart={dragStart({ t: "block", kind: k })} onDoubleClick={() => insert({ t: "block", kind: k }, null, true)} className="flex cursor-grab items-center justify-between gap-1 rounded bg-neutral-800 px-2 py-1 text-xs hover:bg-neutral-700" title="Ziehen oder doppelklicken">
                  {POS_KINDS[k].label}
                  <button type="button" onClick={() => insert({ t: "block", kind: k }, null, true)} aria-label={`${POS_KINDS[k].label} hinzufügen`} className="size-9 shrink-0 text-lg text-amber-400 lg:hidden">＋</button>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-neutral-800 p-2">
            {avail.site ? (
              <div className="mb-2 px-1 text-xs">
                <label className="block">
                  <span className="mb-1 block text-neutral-400">Material von</span>
                  <select value={source?.id ?? ""} onChange={(e) => setSourceId(e.target.value)} className="input !py-1.5 text-sm">
                    <option value="">{avail.site.name} (eigenes Team)</option>
                    {avail.elsewhere.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                {source && <p className="mt-1 text-emerald-300">Was du jetzt hinzufügst, wird bei {source.name} entnommen.</p>}
              </div>
            ) : (
              <p className="mb-2 px-1 text-xs text-neutral-500">{avail.team ? `${avail.team} hat noch keinen Lagerort. Es wird das gesamte Material gezeigt.` : "Noch kein Team gewählt. Es wird das gesamte Material gezeigt."}</p>
            )}
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Artikel suchen (Name oder Nr.) …" className="input !py-1.5 text-sm" />
            <div className="mt-2">
              {hits ? (
                <>
                  {hits.map((a) => <ArticleRow key={a.id} a={a} depth={-1} />)}
                  {hits.length === 0 && <p className="p-2 text-xs text-neutral-500">Nichts gefunden.</p>}
                </>
              ) : (
                <>
                  <Tree parent={null} depth={0} />
                  {artsIn(null).length > 0 && (
                    <>
                      <div className="mt-2 px-1 text-[11px] uppercase text-neutral-500">ohne Kategorie</div>
                      {artsIn(null).map((a) => <ArticleRow key={a.id} a={a} depth={0} />)}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </aside>
      )}

      <div className={`${catalog ? "hidden lg:block" : ""} min-w-0 flex-1 space-y-2`}>
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => run(() => importRequest(bookingId))} className="btn-ghost !py-1.5 text-sm" disabled={pending}>⤓ Anfrage importieren</button>
            {selected.size > 0 && (
              <button type="button" onClick={() => { run(() => deletePositions(bookingId, [...selected])); setSelected(new Set()); }} className="btn-ghost !py-1.5 text-sm text-red-300">{selected.size} markierte löschen</button>
            )}
            {target && <span className="rounded bg-amber-500/15 px-2 py-1 text-xs text-amber-200">Neue Artikel landen unter „{target.name}“ (Doppelklick/＋)</span>}
            <span className="ml-auto text-xs text-neutral-500">{pending ? "speichert …" : `${rows.length} Zeilen`}</span>
          </div>
        )}
        {(unfilled.length > 0 || foreign.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-700 bg-amber-500/10 p-3 text-sm text-amber-100">
            <div>
              {unfilled.length > 0 && <div>Noch ohne Gerät: {unfilled.map((r) => `${r.quantity.toLocaleString("de-DE")}× ${r.name}`).join(", ")}. {!avail.team ? "Wähle oben das Team, dann werden die Geräte von dessen Lagerort eingesetzt." : !avail.site ? `${avail.team} braucht dafür einen Lagerort.` : `Am Lagerort ${avail.site.name} ist dafür nichts mehr frei.`}{[...new Set(unfilled.map((r) => r.articleId!))].map((id) => <Borrow key={id} from={id} devices={allArticles.filter((a) => a.standsForId === id).map((a) => a.id)} need={unfilled.filter((r) => r.articleId === id).reduce((n, r) => Math.max(n, r.quantity), 0)} />)}</div>}
              {foreign.length > 0 && <div>Nicht am Lagerort {avail.site!.name}: {foreign.map((r) => r.name).join(", ")}</div>}
              {packing && <div className="text-xs">Der Job wird schon gepackt, deshalb werden Geräte nicht mehr automatisch getauscht.</div>}
            </div>
            {!readOnly && avail.site && !packing && <button type="button" disabled={pending} onClick={() => run(() => matchTeamDevices(bookingId))} className="btn-ghost !py-1.5 text-sm">Geräte neu zuordnen</button>}
          </div>
        )}
        {vacant.length > 0 && <div className="rounded-xl border border-amber-700 bg-amber-500/10 p-3 text-sm text-amber-100">Noch zu besetzen: {vacant.map((r) => `${seatsLeft(r).toLocaleString("de-DE")}× ${r.name}`).join(", ")}. Das Material steht hier, sobald die angefragte Person zusagt (Reiter „Personal“).</div>}
        {missing.length > 0 && (
          <div className="rounded-xl border border-red-700 bg-red-950/40 p-3 text-sm">
            <div className="font-semibold text-red-200">⚠ Engpass: {missing.length} Artikel reichen an den VA-Tagen nicht</div>
            <ul className="mt-1 text-red-100">{missing.map((m) => <li key={m.key}>{m.name}: gebraucht {m.n}, frei{m.place ? ` am Lagerort ${m.place}` : ""} {Math.max(0, m.free)} → {m.n - Math.max(0, m.free)} fehlen{avail.tied[m.id] ? ` (${avail.tied[m.id].toLocaleString("de-DE")} weitere stecken in festen Einheiten)` : ""}{!m.siteId && rows.some((r) => r.articleId === m.id && !r.bundleChild && !r.rentIn && !r.fromSiteId) && <Borrow from={m.id} devices={[m.id]} need={m.n - Math.max(0, m.free)} />}</li>)}</ul>
            <p className="mt-1 text-xs text-red-200/80">Fehlmengen zumieten: Position als „Zum.“ markieren oder unter „Pläne & Dokumente“ eine Zumietanfrage an einen Lieferanten erstellen.</p>
          </div>
        )}
        {notice && <div className="flex items-start justify-between gap-2 rounded-lg border border-amber-700 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"><span>⏳ {notice}</span><button type="button" onClick={() => setNotice(null)} className="text-xs">✕</button></div>}
        <div
          className={`overflow-x-auto rounded-xl border ${over === "end" ? "border-amber-500" : "border-neutral-800"}`}
          onDragOver={(e) => { if (!readOnly) { e.preventDefault(); setOver((o) => o ?? "end"); } }}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => onDrop(e, null)}
        >
          <table className="w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
              <tr>
                <th className="w-6 p-2" />
                <th className="p-2">Pos</th>
                <th className="p-2">Nr.</th>
                <th className="min-w-52 p-2 lg:min-w-40">Bezeichnung</th>
                <th className="p-2 text-right">Menge</th>
                <th className="p-2 text-right" title="Frei an den VA-Tagen (Bestand minus andere Jobs)">frei</th>
                <th className="p-2">Einh.</th>
                <th className="p-2 text-right" title="Mietfaktor (Tage laut Staffel in den Einstellungen, z. B. 2 Tage = 1,5)">Faktor</th>
                <th className="p-2 text-right">Einzelpreis</th>
                <th className="p-2 text-right" title="Rabatt in Prozent, 100 = komplett rausrabattiert">Rab.%</th>
                <th className="p-2 text-right">Gesamt</th>
                <th className="whitespace-nowrap p-2" title="Zumiete / auf Kundendokumente drucken">Zum. 🖨</th>
              </tr>
            </thead>
            <tbody>
              {view.map(({ r, def, total, sub, no, lvl }) => {
                const printBox = (
                    <input type="checkbox" checked={!r.hidden} disabled={readOnly} onChange={(e) => patch(r.id, { hidden: !e.target.checked })} title={r.hidden ? "Wird nicht gedruckt (intern)" : "Wird auf Angebot/AB/Rechnung gedruckt"} className="accent-amber-500" />
                );
                const printCell = <td className="whitespace-nowrap p-2 text-right">{printBox}</td>;
                const num = (k: "quantity" | "days" | "unitPrice" | "discount", cls = "w-16") => (
                  <input
                    key={`${r.id}${k}${r[k]}`}
                    defaultValue={String(r[k]).replace(".", ",")}
                    disabled={readOnly || (k === "quantity" && locked.has(r.id))}
                    onBlur={(e) => {
                      const v = parseFloat(e.target.value.replace(",", "."));
                      if (Number.isFinite(v) && v !== r[k]) patch(r.id, { [k]: v });
                    }}
                    className={`${cls} rounded bg-transparent px-1 py-0.5 text-right hover:bg-neutral-800 focus:bg-neutral-800 focus:outline-none`}
                  />
                );
                return (
                  <tr
                    key={r.id}
                    draggable={!readOnly && !locked.has(r.id)}
                    onDragStart={dragStart({ t: "row", id: r.id })}
                    onDragOver={(e) => { if (!readOnly) { e.preventDefault(); e.stopPropagation(); setOver(r.id); } }}
                    onDrop={(e) => onDrop(e, r.id)}
                    className={`border-t ${over === r.id ? "border-t-2 border-t-amber-500" : "border-neutral-800"} ${r.kind === "HEADING" ? "bg-neutral-900" : ""} ${r.kind === "SUBTOTAL" ? "bg-neutral-900/60" : ""} ${selected.has(r.id) ? "bg-amber-500/10" : ""} ${r.hidden ? "opacity-50" : ""}`}
                  >
                    <td className="p-1 text-center">
                      {!readOnly && !locked.has(r.id) && <input type="checkbox" checked={selected.has(r.id)} onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} className="accent-amber-500" />}
                    </td>
                    <td className="cursor-grab p-2 text-xs text-neutral-500">{no ?? ""}</td>
                    <td className="p-2 font-mono text-xs text-neutral-400">{r.number ?? ""}</td>
                    <td className="p-1" colSpan={r.kind === "HEADING" || r.kind === "NOTE" ? 8 : r.kind === "SUBTOTAL" ? 7 : 1}>
                      <div className="group/name flex items-center gap-1" style={{ paddingLeft: lvl * 22 }}>
                      {lvl > 0 && <span className="text-neutral-600">└</span>}
                      <div className="min-w-0 flex-1">
                      {r.kind === "NOTE" ? (
                        <textarea key={r.id + r.name} defaultValue={r.name} disabled={readOnly} rows={2} onBlur={(e) => e.target.value !== r.name && patch(r.id, { name: e.target.value })} className="w-full rounded bg-transparent px-1 text-sm italic text-neutral-300 hover:bg-neutral-800 focus:bg-neutral-800 focus:outline-none" />
                      ) : (
                        <input
                          key={r.id + r.name}
                          defaultValue={r.name}
                          disabled={readOnly}
                          onBlur={(e) => e.target.value !== r.name && patch(r.id, { name: e.target.value })}
                          className={`w-full rounded bg-transparent px-1 py-0.5 hover:bg-neutral-800 focus:bg-neutral-800 focus:outline-none ${r.kind === "HEADING" ? "text-base font-bold" : r.kind === "SUBTOTAL" ? "text-right font-semibold" : ""}`}
                        />
                      )}
                      {def.priced && r.kind !== "ARTICLE" && <span className="px-1 text-[10px] uppercase text-neutral-500">{def.short}</span>}
                      {r.articleId && crew.has(r.articleId) ? <span className={`px-1 text-[10px] uppercase ${seatsLeft(r) > 0 ? "text-amber-300" : "text-emerald-300"}`}>{seatsLeft(r) > 0 ? "Person noch offen" : "besetzt"}</span> : r.articleId && placeholders.has(r.articleId) && <span className="px-1 text-[10px] uppercase text-amber-300">Platzhalter, noch kein Gerät</span>}
                      {r.staffRequestId && !r.bundleChild && <span className="px-1 text-[10px] font-semibold text-emerald-300">bringt {bringers[r.staffRequestId] ?? "die Person"} mit</span>}
                      {r.placeholderId && <span className="px-1 text-[10px] text-emerald-300">für {allArticles.find((a) => a.id === r.placeholderId)?.name ?? "Platzhalter"}</span>}
                      {lent(r) && !r.bundleChild && <span className="px-1 text-[10px] font-semibold text-sky-300">von {lent(r)!.name}</span>}
                      {isSet(r) && <span className="px-1 text-[10px] uppercase text-violet-300">Loses Set</span>}
                      {isUnit(r) && <span className="px-1 text-[10px] uppercase text-sky-300">Feste Einheit</span>}
                      {r.bundleChild && <span className="px-1 text-[10px] text-neutral-500">{locked.has(r.id) ? "fest in der Einheit" : "im Set enthalten"}</span>}
                      </div>
                      {!readOnly && r.kind !== "SUBTOTAL" && !locked.has(r.id) && (
                        <span className={`${selected.has(r.id) ? "flex" : "hidden lg:flex"} shrink-0 gap-0.5 lg:opacity-0 lg:group-hover/name:opacity-100`}>
                          <button type="button" onClick={() => moveUp(r)} aria-label={`${r.name} nach oben`} title="Nach oben" className="rounded px-1 text-xs text-neutral-400 hover:bg-neutral-700 max-lg:size-9 max-lg:text-lg lg:hidden">↑</button>
                          {r.parentId && <button type="button" onClick={() => outdent(r)} title="Ausrücken (eine Ebene höher)" className="rounded px-1 text-xs text-neutral-400 hover:bg-neutral-700 max-lg:size-9 max-lg:text-lg">←</button>}
                          <button type="button" onClick={() => indent(r)} title="Einrücken (Unterposition der Zeile darüber)" className="rounded px-1 text-xs text-neutral-400 hover:bg-neutral-700 max-lg:size-9 max-lg:text-lg">→</button>
                        </span>
                      )}
                      </div>
                    </td>
                    {def.priced && (
                      <>
                        <td className="p-1 text-right">{num("quantity")}{r.includedQty > 0 && <div className="px-1 text-[10px] leading-tight text-teal-400" title="Diese Menge steckt in der Anlage/im Paket und wird nicht berechnet">{r.includedQty.toLocaleString("de-DE")} in Anlage{r.quantity > r.includedQty ? ` +${(r.quantity - r.includedQty).toLocaleString("de-DE")} Zusatz` : ""}</div>}</td>
                        <td className="p-1 text-right text-xs">
                          {r.kind === "ARTICLE" && r.articleId ? (
                            r.staffRequestId || crew.has(r.articleId) ? <span className="text-neutral-600">–</span> : isSet(r) ? <span className="text-violet-300">Set</span> : locked.has(r.id) ? <span className="text-neutral-500">fest</span> : r.rentIn ? <span className="text-sky-400">Zumiete</span> : (ownNeed.get(needKey(r)) ?? 0) > free(needKey(r)) ? <span className="font-semibold text-red-400" title="Nicht genug im Bestand">⚠ {free(needKey(r))}</span> : <span className="text-emerald-400">{free(needKey(r))}</span>
                          ) : <span className="text-neutral-600">–</span>}
                        </td>
                        <td className="p-1"><input key={r.id + r.unit} defaultValue={r.unit} disabled={readOnly} onBlur={(e) => e.target.value !== r.unit && patch(r.id, { unit: e.target.value })} className="w-12 rounded bg-transparent px-1 hover:bg-neutral-800 focus:outline-none" /></td>
                        <td className="p-1 text-right">{def.rent ? num("days", "w-12") : <span className="px-1 text-neutral-600">–</span>}</td>
                        <td className="p-1 text-right">{num("unitPrice", "w-16")}</td>
                        <td className="p-1 text-right">{num("discount", "w-9")}</td>
                        <td className="whitespace-nowrap p-2 text-right">{r.hidden ? <span className="text-xs text-neutral-500">intern</span> : r.discount >= 100 ? <span className="text-xs text-neutral-500">rabattiert</span> : r.includedQty > 0 && r.quantity <= r.includedQty ? <span className="text-xs text-teal-400">in Anlage</span> : eur(total)}</td>
                        <td className="whitespace-nowrap p-2 text-center"><input type="checkbox" checked={r.rentIn} disabled={readOnly || locked.has(r.id)} onChange={(e) => patch(r.id, { rentIn: e.target.checked })} title="Zumietartikel" className="accent-sky-500" /> {printBox}</td>
                      </>
                    )}
                    {r.kind === "SUBTOTAL" && (
                      <>
                        <td className="whitespace-nowrap p-2 text-right font-semibold">{eur(sub ?? 0)}</td>
                        {printCell}
                      </>
                    )}
                    {(r.kind === "HEADING" || r.kind === "NOTE") && printCell}
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={12} className="p-10 text-center text-neutral-500">
                    Noch keine Positionen. Klicke auf „Anfrage importieren“ oder füge Artikel und Bausteine hinzu<span className="hidden lg:inline"> (von links hierher ziehen)</span>.
                  </td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-neutral-700 bg-neutral-900">
                  <td colSpan={10} className="p-2 text-right font-semibold">Summe netto</td>
                  <td className="whitespace-nowrap p-2 text-right font-bold">{eur(net)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {!readOnly && <p className="text-xs text-neutral-500">Zeilen per Ziehen umsortieren (Unterpositionen wandern mit). → macht eine Zeile zur Unterposition der Zeile darüber, ← rückt sie wieder aus. Ist genau eine Zeile markiert, landen per Doppelklick/＋ eingefügte Artikel darunter. Felder direkt anklicken und ändern; gespeichert wird beim Verlassen des Feldes. „Zum.“ markiert Zumietartikel. „Rab. %“ rabattiert (100 = kostenlos, steht so auf dem Angebot). Ohne Haken bei „Druck“ bleibt eine Position intern. Material aus der Anlage zählt bis zur Anlagenmenge nicht, nur die Mehrmenge wird berechnet.</p>}
      </div>
    </div>
  );
}
