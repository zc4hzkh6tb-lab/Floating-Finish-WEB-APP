import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import Link from "next/link";
import { LED_PLACEMENTS, LED_SOURCE, type LedPlacement, type LedSource } from "@/lib/booking";
import { deleteNote, saveNote, toggleChecklistItem, toggleMaterialPacked } from "../../team-actions";
import { readContacts } from "@/lib/contacts";
import { fmtDay } from "@/lib/labels";
import { Box, H } from "../../ui";

export const dynamic = "force-dynamic";

export default async function ProjektPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const b = await prisma.bookingRequest.findUnique({
    where: { id },
    include: {
      days: { orderBy: { date: "asc" } },
      times: { orderBy: [{ date: "asc" }, { time: "asc" }] },
      series: { include: { series: true } },
      package: true,
      addons: { include: { addon: true, days: true }, orderBy: { addon: { sortOrder: "asc" } } },
      ledWall: true,
      staff: { where: { status: { in: ["OFFEN", "ZUGESAGT"] } }, include: { user: true, days: true } },
      checklists: { include: { items: { orderBy: { sortOrder: "asc" } } }, orderBy: { createdAt: "asc" } },
      materials: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { article: { include: { category: true } } } },
      plans: { where: { visibleToTeam: true }, orderBy: { updatedAt: "desc" } },
      chat: true,
      locationRef: true,
    },
  });
  const playout = b?.ledPlayout ? await prisma.ledPlayoutOption.findUnique({ where: { code: b.ledPlayout } }) : null;
  if (!b) notFound();
  // Team sieht nur Projekte, zu denen es angefragt wurde
  if (user.role === "TEAM" && !b.staff.some((s) => s.userId === user.id)) notFound();
  // Persönliche Checklisten aus Vorlagen für die eigenen Positionen (einmalig je Job anlegen)
  const myPositions = await prisma.position.findMany({ where: { users: { some: { id: user.id } } }, select: { id: true } });
  if (myPositions.length) {
    const tpls = await prisma.checklistTemplate.findMany({ where: { active: true, positionId: { in: myPositions.map((p) => p.id) } } });
    for (const t of tpls) {
      if (b.checklists.some((c) => c.userId === user.id && c.templateId === t.id)) continue;
      const c = await prisma.checklist.create({ data: { bookingId: b.id, userId: user.id, templateId: t.id, name: t.name, items: { create: t.items.map((text, i) => ({ text, sortOrder: i })) } }, include: { items: { orderBy: { sortOrder: "asc" } } } });
      b.checklists.push(c);
    }
  }
  const mine = b.checklists.filter((c) => c.userId === user.id);
  const shared = b.checklists.filter((c) => !c.userId);
  const notes = await prisma.note.findMany({ where: { bookingId: b.id, OR: [{ userId: user.id }, { shared: true }] }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" } });
  const answers = (Array.isArray(b.customAnswers) ? b.customAnswers : []) as { label: string; answer: string }[];
  const gear = await prisma.jobPosition.findMany({ where: { bookingId: b.id, staffRequest: { userId: user.id, status: "ZUGESAGT" } }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, quantity: true, bundleChild: true } });
  const crew = b.staff.filter((s) => s.status === "ZUGESAGT");
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.eventLocation)}`;

  return (
    <div>
      <div className="px-4 pt-4">
        <h1 className="text-2xl font-bold">{b.eventName}</h1>
        <a href={maps} target="_blank" rel="noreferrer" className="text-sm text-amber-400">{b.eventLocation} ↗</a>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {b.series.map((s) => <span key={s.seriesId} className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-white" style={{ backgroundColor: s.series.color }}>{s.series.name}</span>)}
        </div>
      </div>

      <H>Tage</H>
      <Box>
        {b.days.map((d) => (
          <div key={d.id} className="flex justify-between border-b border-neutral-800 py-1.5 last:border-0">
            <span>{fmtDay(d.date)}</span><span className="text-neutral-400">{d.startTime}–{d.endTime}</span>
          </div>
        ))}
        {b.times.length > 0 && (
          <div className="mt-2 border-t border-neutral-800 pt-2">
            <div className="mb-1 text-xs text-neutral-500">Zeiten</div>
            {b.times.map((t) => (
              <div key={t.id} className="grid grid-cols-[88px_56px_1fr] gap-2 py-0.5 text-sm">
                <span className="text-neutral-400">{fmtDay(t.date)}</span>
                <span className="font-semibold tabular-nums">{t.time}</span>
                <span>{t.label}{t.endTime && <span className="text-neutral-500"> bis {t.endTime}</span>}{t.note && <span className="block text-xs text-neutral-500">{t.note}</span>}</span>
              </div>
            ))}
          </div>
        )}
      </Box>

      {gear.length > 0 && (
        <>
          <H>Das bringst du mit</H>
          <Box>{gear.map((g) => <div key={g.id} className={`py-0.5 text-sm ${g.bundleChild ? "pl-6 text-neutral-400" : ""}`}><span className="tabular-nums text-neutral-400">{g.quantity.toLocaleString("de-DE")}×</span> {g.name}</div>)}</Box>
        </>
      )}

      <H>Setup</H>
      <Box>
        <Row k="Paket" v={b.package?.name} />
        <Row k="Perspektiven" v={b.perspectives} />
        <Row k="Sprecher" v={b.speakers} />
        <Row k="LED-Wand" v={b.ledWallSource ? (LED_SOURCE[b.ledWallSource as LedSource] ?? b.ledWallSource) : null} />
        <Row k="LED-Bespielung" v={playout?.name ?? b.ledPlayout} />
        <Row k="Klassen" v={b.classes} />
        {b.addons.length > 0 && (
          <div className="mt-2 border-t border-neutral-800 pt-2">
            <div className="mb-1 text-xs text-neutral-500">Add-ons</div>
            {b.addons.map((a) => (
              <div key={a.id} className="text-sm">
                {a.addon.name} <span className="text-neutral-500">({b.days.filter((d) => a.days.some((x) => x.dayId === d.id)).map((d) => fmtDay(d.date)).join(", ")})</span>
              </div>
            ))}
          </div>
        )}
        {b.ledWall && (
          <div className="mt-2 border-t border-neutral-800 pt-2 text-sm">
            <div className="mb-1 text-xs text-neutral-500">LED-Wand</div>
            {b.ledWall.count} × {b.ledWall.size} · {b.ledWall.placements.map((p) => LED_PLACEMENTS[p as LedPlacement] ?? p).join(", ")}
          </div>
        )}
      </Box>

      {(b.chat || b.plans.length > 0) && (
        <div className="mx-4 mt-4 flex flex-wrap gap-2">
          {b.chat && <Link href={`/app/chat/${b.chat.id}`} className="btn-ghost">💬 Projekt-Chat</Link>}
          {b.plans.map((p) => <Link key={p.id} href={`/app/plan/${p.id}`} className="btn-ghost">🗺️ {p.name}</Link>)}
        </div>
      )}

      {[...mine, ...shared].map((c) => (
        <div key={c.id}>
          <H>{c.userId ? "👤 " : ""}{c.name} <span className="text-sm font-normal text-neutral-500">{c.items.filter((i) => i.done).length}/{c.items.length}</span></H>
          <Box>
            {c.items.map((i) => (
              <form key={i.id} action={toggleChecklistItem}>
                <input type="hidden" name="itemId" value={i.id} />
                <button className="flex w-full items-start gap-3 py-1.5 text-left text-sm">
                  <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border ${i.done ? "border-emerald-500 bg-emerald-500 text-black" : "border-neutral-500"}`}>{i.done ? "✓" : ""}</span>
                  <span className={i.done ? "text-neutral-500 line-through" : ""}>{i.text}{i.done && i.doneBy && <span className="ml-1 text-xs no-underline">({i.doneBy})</span>}</span>
                </button>
              </form>
            ))}
          </Box>
        </div>
      ))}

      <H>Notizen</H>
      {notes.map((n) => (
        <Box key={n.id} className={n.userId === user.id ? "" : "border-sky-900"}>
          {n.userId === user.id ? (
            <form action={saveNote} className="space-y-2">
              <input type="hidden" name="id" value={n.id} /><input type="hidden" name="bookingId" value={b.id} />
              <textarea name="text" defaultValue={n.text} rows={3} className="input text-sm" />
              <div className="flex items-center justify-between gap-2 text-sm">
                <label className="flex items-center gap-2 text-neutral-400"><input type="checkbox" name="shared" defaultChecked={n.shared} className="size-4 accent-amber-500" />fürs Team sichtbar</label>
                <span className="flex gap-2"><button formAction={deleteNote} className="btn-ghost !py-1 text-red-400">Löschen</button><button className="btn-ghost !py-1">Speichern</button></span>
              </div>
            </form>
          ) : (
            <>
              <div className="text-xs text-sky-300">{n.user.name}</div>
              <p className="whitespace-pre-wrap text-sm">{n.text}</p>
            </>
          )}
        </Box>
      ))}
      <Box>
        <form action={saveNote} className="space-y-2">
          <input type="hidden" name="bookingId" value={b.id} />
          <textarea name="text" rows={2} placeholder="Neue Notiz zu diesem Job …" className="input text-sm" required />
          <div className="flex items-center justify-between text-sm">
            <label className="flex items-center gap-2 text-neutral-400"><input type="checkbox" name="shared" className="size-4 accent-amber-500" />fürs Team sichtbar</label>
            <button className="btn-ghost !py-1">Hinzufügen</button>
          </div>
        </form>
      </Box>

      <div className="grid grid-cols-2 gap-2">
        <Link href={`/app/projekt/${b.id}/scan`} className="rounded-xl bg-amber-500 px-3 py-3 text-center text-sm font-semibold text-black">📷 Packen / Rückgabe</Link>
        <Link href={`/app/schaden?job=${b.id}`} className="rounded-xl border border-red-900 px-3 py-3 text-center text-sm text-red-300">⚠ Schaden melden</Link>
        <Link href={`/app/projekt/${b.id}/ablauf`} className="rounded-xl border border-neutral-700 px-3 py-3 text-center text-sm">🎬 Sendeablauf</Link>
        <Link href={`/app/projekt/${b.id}/technik`} className="rounded-xl border border-neutral-700 px-3 py-3 text-center text-sm">📶 Technik-Check</Link>
      </div>
      {b.materials.length > 0 && (
        <>
          <H>Material <span className="text-sm font-normal text-neutral-500">{b.materials.filter((m) => m.packed).length}/{b.materials.length} gepackt</span></H>
          <Box>
            {b.materials.map((m) => (
              <form key={m.id} action={toggleMaterialPacked}>
                <input type="hidden" name="itemId" value={m.id} />
                <button className="flex w-full items-center gap-3 py-1 text-left text-sm">
                  <span className={`flex size-5 shrink-0 items-center justify-center rounded border ${m.packed ? "border-emerald-500 bg-emerald-500 text-black" : "border-neutral-500"}`}>{m.packed ? "✓" : ""}</span>
                  <span className="w-10 text-right tabular-nums text-neutral-400">{m.quantity}×</span>
                  <span className={m.packed ? "text-neutral-500" : ""}>{m.name}{m.note && <span className="text-neutral-500"> – {m.note}</span>}</span>
                </button>
              </form>
            ))}
          </Box>
        </>
      )}

      {b.locationRef && (
        <>
          <H>Location</H>
          <Box>
            <Row k="Name" v={b.locationRef.name} />
            <Row k="Adresse" v={[b.locationRef.street, [b.locationRef.zip, b.locationRef.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")} />
            <Row k="Kontakt vor Ort" v={[b.locationRef.contactName, b.locationRef.phone].filter(Boolean).join(" · ")} />
            <Row k="Strom" v={b.locationRef.power} />
            <Row k="Internet" v={b.locationRef.internet} />
            <Row k="Bahn / Gelände" v={b.locationRef.trackInfo} />
            <Row k="Notizen" v={b.locationRef.notes} />
          </Box>
        </>
      )}

      <H>Kontakte vor Ort</H>
      <Box>
        {[{ role: "Ansprechpartner", name: b.contactName, phone: b.contactPhone ?? "" }, ...readContacts(b.extraContacts)].map((c, i) => (
          <Row key={i} k={c.role} v={<>{c.name}{c.phone && <> · <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="whitespace-nowrap text-amber-400">{c.phone}</a></>}</>} />
        ))}
      </Box>

      <H>VA-Infos</H>
      <Box>
        <Row k="Zuschauer" v={b.expectedVisitors} />
        <Row k="Catering" v={b.catering} />
        <Row k="Übernachtung" v={b.accommodation} />
        <Row k="Internet" v={b.internet} />
        <Row k="Sonstiges" v={b.notes} />
        {answers.map((a) => <Row key={a.label} k={a.label} v={a.answer} />)}
      </Box>

      <H>Crew</H>
      <Box>
        {crew.length === 0 && <p className="text-sm text-neutral-500">Noch keine Zusagen</p>}
        {crew.map((s) => (
          <div key={s.id} className="flex justify-between py-1 text-sm">
            <span>{s.user.name}</span><span className="text-neutral-400">{s.task}</span>
          </div>
        ))}
      </Box>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  if (v === null || v === undefined || v === "") return null;
  return (
    <div className="grid grid-cols-[120px_1fr] gap-2 py-0.5 text-sm">
      <span className="text-neutral-500">{k}</span><span>{v}</span>
    </div>
  );
}
