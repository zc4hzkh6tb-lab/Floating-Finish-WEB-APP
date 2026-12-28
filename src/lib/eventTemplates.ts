import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { blockedAddons, jobFitInclude, jobRig } from "./addonFit";
import { addPositions, importRequest, type NewPos } from "@/app/backoffice/position-actions";

export const TIME_ANCHORS: Record<string, string> = { START: "erster VA-Tag", ENDE: "letzter VA-Tag", TAEGLICH: "jeder VA-Tag" };

const DAY = 864e5;

/** Aktive Vorlagen für die Auswahl im Job, nach Anlage sortiert. */
export async function eventTemplateChoices() {
  const list = await prisma.eventTemplate.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, rigId: true, rig: { select: { name: true, sortOrder: true } } },
  });
  return list.sort((a, b) => (a.rig?.sortOrder ?? 1e9) - (b.rig?.sortOrder ?? 1e9));
}
export type TemplateChoice = Awaited<ReturnType<typeof eventTemplateChoices>>[number];

/**
 * Event-Vorlage in einen Job übernehmen. Vorhandenes bleibt stehen: Es wird nur ergänzt, was noch fehlt.
 * Mit replaceSetup werden Paket, Perspektiven und Sprecher durch die Werte der Vorlage ersetzt.
 * Der Aufrufer prüft die Rechte.
 */
export async function applyEventTemplate(bookingId: string, templateId: string, actor: string, replaceSetup = false) {
  const [t, b] = await Promise.all([
    prisma.eventTemplate.findUniqueOrThrow({
      where: { id: templateId },
      include: { addons: true, checklists: true, plans: true, times: true, items: true, rig: { include: { excludedAddons: true } }, package: true },
    }),
    prisma.bookingRequest.findUniqueOrThrow({
      where: { id: bookingId },
      include: { days: { orderBy: { date: "asc" } }, addons: true, times: true, checklists: { where: { removed: false } }, plans: { select: { name: true } }, ...jobFitInclude, _count: { select: { positions: true } } },
    }),
  ]);
  const done: string[] = [];
  const kept: string[] = [];

  // Paket und Grundsetup
  const setup: Prisma.BookingRequestUncheckedUpdateInput = { eventTemplateId: t.id };
  if (t.packageId && t.packageId !== b.packageId) {
    if (!b.packageId || replaceSetup) {
      setup.packageId = t.packageId;
      done.push(`Paket ${t.package!.name}`);
    } else kept.push("Paket");
  }
  if (t.perspectives != null && t.perspectives !== b.perspectives) {
    if (b.perspectives == null || replaceSetup) setup.perspectives = t.perspectives;
    else kept.push("Perspektiven");
  }
  if (t.speakers != null && t.speakers !== b.speakers) {
    if (b.speakers == null || replaceSetup) setup.speakers = t.speakers;
    else kept.push("Sprecher");
  }

  // Add-ons, die nicht zur Anlage passen, bleiben draußen
  const pkg = setup.packageId ? await prisma.package.findUniqueOrThrow({ where: { id: t.packageId! }, include: jobFitInclude.package.include }) : b.package;
  const blocked = blockedAddons(pkg, jobRig({ package: pkg, packageId: pkg?.id ?? null, eventTemplate: t }));
  const missing = b.days.length ? t.addons.filter((a) => !b.addons.some((x) => x.addonId === a.id)) : [];
  const addons = missing.filter((a) => !blocked.has(a.id));
  const unfit = missing.filter((a) => blocked.has(a.id));
  if (addons.length) done.push(`${addons.length} Add-on${addons.length > 1 ? "s" : ""}`);

  // Zeiten auf die VA-Tage umrechnen
  const times = b.days.length
    ? t.times.flatMap((x) => {
        const base = x.anchor === "TAEGLICH" ? b.days : [x.anchor === "ENDE" ? b.days.at(-1)! : b.days[0]];
        return base.map((d) => ({ label: x.label, date: new Date(+d.date + x.dayOffset * DAY), time: x.time, endTime: x.endTime, note: x.note }));
      }).filter((x) => !b.times.some((y) => y.label === x.label && +y.date === +x.date))
    : [];
  if (times.length) done.push(`${times.length} Zeit${times.length > 1 ? "en" : ""}`);

  const checklists = t.checklists.filter((c) => !b.checklists.some((x) => x.templateId === c.id || x.name === c.name));
  if (checklists.length) done.push(`${checklists.length} Checkliste${checklists.length > 1 ? "n" : ""}`);
  const plans = t.plans.filter((p) => !b.plans.some((x) => x.name === p.name));
  if (plans.length) done.push(`${plans.length} ${plans.length > 1 ? "Pläne" : "Plan"}`);

  await prisma.$transaction([
    prisma.bookingRequest.update({ where: { id: b.id }, data: setup }),
    ...addons.map((a) => prisma.bookingAddon.create({ data: { bookingId: b.id, addonId: a.id, days: { create: b.days.map((d) => ({ dayId: d.id })) } } })),
    ...times.map((x) => prisma.bookingTime.create({ data: { ...x, bookingId: b.id } })),
    ...checklists.map((c) => prisma.checklist.create({ data: { bookingId: b.id, templateId: c.id, name: c.name, items: { create: c.items.map((text, i) => ({ text, sortOrder: i })) } } })),
    ...plans.map((p) => prisma.plan.create({ data: { bookingId: b.id, name: p.name, data: p.data as Prisma.InputJsonValue, visibleToTeam: p.visibleToTeam } })),
  ]);

  // Material nur in eine leere Positionsliste, sonst käme die Anlage doppelt hinein
  if (b._count.positions === 0) {
    if (t.packageId || t.rigId || t.addons.length) {
      await importRequest(b.id, t.rigId);
      done.push(t.rig ? `Material aus „${t.rig.name}“` : "Positionen aus Paket und Add-ons");
    }
    if (t.items.length) {
      const extra: NewPos[] = [{ kind: "HEADING", name: `Zusatzmaterial ${t.name}` }, ...t.items.map((i) => ({ kind: "ARTICLE", articleId: i.articleId, quantity: i.quantity }))];
      await addPositions(b.id, extra, null);
      done.push(`${t.items.length} Zusatzartikel`);
    }
  } else if (t.rigId || t.items.length) kept.push("Positionen");

  await prisma.bookingEvent.create({
    data: { bookingId: b.id, actor, text: `Event-Vorlage „${t.name}“ übernommen: ${done.join(", ") || "nichts zu ergänzen"}${kept.length ? `. Unverändert gelassen: ${kept.join(", ")}` : ""}${unfit.length ? `. Passt nicht zur Anlage und fehlt deshalb: ${unfit.map((a) => a.name).join(", ")}` : ""}` },
  });
}
