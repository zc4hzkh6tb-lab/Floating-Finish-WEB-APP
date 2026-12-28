import "server-only";
import { prisma } from "./db";
import { rentFactor } from "./pricing";
import { getSettings } from "./settings";
import { setKind } from "./sets";
import { nextArticleNumber } from "./articles";

// Material, das bei Personen liegt (PersonStock), und Positionen mit eigenem Material (Position.bringsGear).
// Im Job steht dafür ein Platzhalter „Startkamera mit Material“. Nach der Zusage hängt das Material der Person darunter.

/** Platzhalter „… mit Material“ zu einer Personalposition anlegen, umbenennen oder stilllegen. */
export async function syncGearArticle(positionId: string) {
  const p = await prisma.position.findUnique({ where: { id: positionId }, include: { gearArticle: { select: { id: true } } } });
  if (!p) return;
  const active = p.bringsGear && p.active;
  const name = `${p.name} mit Material`;
  if (p.gearArticle) await prisma.article.update({ where: { id: p.gearArticle.id }, data: { name, active } });
  else if (active) await prisma.article.create({ data: { name, placeholder: true, quantity: 0, unit: "Pers.", customerVisible: true, crewPositionId: p.id, number: await nextArticleNumber(null) } });
}

/** Personalposition zu einer frei geschriebenen Aufgabe: „Kamera Erdwall links“ gehört zu „Kamera Erdwall“, nicht zu „Kamera“. */
export async function positionForTask(task: string) {
  const t = task.trim().toLowerCase();
  const all = await prisma.position.findMany({ where: { active: true }, select: { id: true, name: true } });
  return all.filter((p) => { const n = p.name.toLowerCase(); return t === n || (t.startsWith(n) && !/[\p{L}\p{N}]/u.test(t[n.length])); }).sort((a, b) => b.name.length - a.name.length)[0]?.id ?? null;
}

/** Was eine Person auf dieser Position mitbringt. */
export function gearOf(userId: string, positionId: string) {
  return prisma.personStock.findMany({
    where: { userId, quantity: { gt: 0 }, article: { active: true }, OR: [{ positions: { none: {} } }, { positions: { some: { id: positionId } } }] },
    include: { article: { select: { id: true, name: true, number: true, unit: true } } },
    orderBy: [{ article: { number: "asc" } }, { article: { name: "asc" } }],
  });
}

/** Automatisch angelegter Platzhalter, weil im Job keiner vorgesehen war. Verschwindet wieder mit der Absage. */
export const autoSlot = (r: { hidden: boolean; unitPrice: number; includedQty: number; quantity: number }) => r.hidden && r.quantity === 1 && r.unitPrice === 0 && r.includedQty === 0;

/** Mitgebrachtes Material einer Person aus dem Job nehmen. */
export async function clearGear(requestId: string) {
  const gear = await prisma.jobPosition.findMany({ where: { staffRequestId: requestId }, select: { id: true, parentId: true } });
  await prisma.jobPosition.deleteMany({ where: { staffRequestId: requestId } });
  for (const id of new Set(gear.map((g) => g.parentId).filter((x): x is string => !!x))) {
    const slot = await prisma.jobPosition.findUnique({ where: { id }, include: { article: { select: { crewPositionId: true } }, _count: { select: { children: true } } } });
    if (slot?.article?.crewPositionId && autoSlot(slot) && slot._count.children === 0) await prisma.jobPosition.delete({ where: { id } });
  }
  return gear.length;
}

/**
 * Material einer zugesagten Person in den Job eintragen, unter den passenden Platzhalter.
 * Das Material ist intern, kostet nichts extra und zählt nicht gegen den allgemeinen Bestand.
 * Ohne Zusage oder ohne Position mit eigenem Material wird es entfernt. Mehrfach aufrufbar.
 */
export async function applyGear(requestId: string): Promise<string[]> {
  await clearGear(requestId);
  const sr = await prisma.staffRequest.findUnique({ where: { id: requestId }, include: { position: { include: { gearArticle: true } } } });
  if (!sr?.position?.bringsGear || sr.status !== "ZUGESAGT") return [];
  const [stock, rows, dayCount, settings, bundleItems] = await Promise.all([
    gearOf(sr.userId, sr.position.id),
    prisma.jobPosition.findMany({ where: { bookingId: sr.bookingId }, orderBy: { sortOrder: "asc" }, include: { article: { select: { crewPositionId: true } }, staffRequest: { select: { userId: true } } } }),
    prisma.bookingDay.count({ where: { bookingId: sr.bookingId } }),
    getSettings(),
    prisma.bundleItem.findMany({ orderBy: { sortOrder: "asc" }, include: { article: true, bundle: { select: { isBundle: true, bundleFixed: true } } } }),
  ]);
  // Hat dieselbe Person im Job zwei Aufgaben, kommt ihr Material nur einmal mit
  const brought = new Map<string, number>();
  for (const r of rows) if (r.staffRequest?.userId === sr.userId && r.articleId) brought.set(r.articleId, (brought.get(r.articleId) ?? 0) + r.quantity);
  const items = stock.map((s) => ({ ...s, quantity: s.quantity - (brought.get(s.articleId) ?? 0) })).filter((s) => s.quantity > 0);
  if (!items.length) return [];

  const people = (slotId: string) => new Set(rows.filter((r) => r.parentId === slotId && r.staffRequestId).map((r) => r.staffRequestId)).size;
  let slot = rows.find((r) => r.article?.crewPositionId === sr.positionId && people(r.id) < r.quantity) as { id: string; sortOrder: number } | undefined;
  const days = rentFactor(Math.max(1, dayCount), settings.miet_staffel);
  let lo: number;
  let hi: number;
  if (slot) {
    // Hinter die letzte Unterposition des Platzhalters
    const tree = new Set([slot.id]);
    let last = rows.findIndex((r) => r.id === slot!.id);
    for (let k = last + 1; k < rows.length && rows[k].parentId && tree.has(rows[k].parentId!); k++) { tree.add(rows[k].id); last = k; }
    lo = rows[last].sortOrder;
    hi = rows[last + 1]?.sortOrder ?? lo + 1000;
  } else {
    if (!sr.position.gearArticle) await syncGearArticle(sr.position.id);
    const art = await prisma.article.findUniqueOrThrow({ where: { crewPositionId: sr.position.id } });
    lo = (rows.at(-1)?.sortOrder ?? 0) + 1;
    hi = lo + 1000;
    slot = await prisma.jobPosition.create({ data: { bookingId: sr.bookingId, kind: "ARTICLE", articleId: art.id, number: art.number, name: art.name, unit: art.unit, days, hidden: true, sortOrder: lo } });
  }
  const contents = (id: string) => bundleItems.filter((b) => b.bundleId === id && setKind(b.bundle) !== "none");
  const size = (id: string, path: string[]): number => (path.includes(id) ? 0 : contents(id).reduce((n, b) => n + 1 + size(b.articleId, [...path, id]), 0));
  const step = (hi - lo) / (items.reduce((n, i) => n + 1 + size(i.articleId, []), 0) + 1);
  let n = 0;
  await prisma.$transaction(async (tx) => {
    const add = async (a: { id: string; name: string; number: string | null; unit: string }, quantity: number, parentId: string, path: string[]) => {
      const row = await tx.jobPosition.create({ data: { bookingId: sr.bookingId, kind: "ARTICLE", articleId: a.id, number: a.number, name: a.name, unit: a.unit, quantity, days, hidden: true, parentId, bundleChild: path.length > 0, staffRequestId: requestId, sortOrder: lo + step * ++n } });
      if (!path.includes(a.id)) for (const b of contents(a.id)) await add(b.article, quantity * b.quantity, row.id, [...path, a.id]);
    };
    for (const i of items) await add(i.article, i.quantity, slot!.id, []);
  });
  return items.map((i) => `${i.quantity}× ${i.article.name}`);
}

/** Kommt ein Platzhalter erst nach der Zusage in den Job, zieht das Material aus der automatisch angelegten Zeile dorthin um. */
export async function moveAutoGear(bookingId: string) {
  const slots = await prisma.jobPosition.findMany({ where: { bookingId, article: { crewPositionId: { not: null } } }, include: { article: { select: { crewPositionId: true } }, children: { where: { staffRequestId: { not: null } }, orderBy: { sortOrder: "asc" }, select: { staffRequestId: true } } } });
  const people = (s: (typeof slots)[number]) => [...new Set(s.children.map((c) => c.staffRequestId!))];
  for (const auto of slots.filter(autoSlot)) {
    const target = slots.find((s) => !autoSlot(s) && s.article?.crewPositionId === auto.article?.crewPositionId && people(s).length < s.quantity);
    const [request] = people(auto);
    if (!target || !request) continue;
    const last = await prisma.jobPosition.findFirst({ where: { bookingId, sortOrder: { gt: target.sortOrder } }, orderBy: { sortOrder: "asc" }, select: { sortOrder: true } });
    const gear = await prisma.jobPosition.findMany({ where: { staffRequestId: request }, orderBy: { sortOrder: "asc" }, select: { id: true, parentId: true } });
    const step = ((last?.sortOrder ?? target.sortOrder + 1000) - target.sortOrder) / (gear.length + 1);
    await prisma.$transaction([
      ...gear.map((g, i) => prisma.jobPosition.update({ where: { id: g.id }, data: { sortOrder: target.sortOrder + step * (i + 1), ...(g.parentId === auto.id ? { parentId: target.id } : {}) } })),
      prisma.jobPosition.delete({ where: { id: auto.id } }),
    ]);
    target.children.push({ staffRequestId: request });
  }
}

export type GearState = { bringsGear: boolean; items: string[]; inJob: string[]; stale: boolean };
/** Je Zusage oder Anfrage eines Jobs: was die Person mitbringt und ob der Job noch dazu passt. */
export async function jobGear(bookingId: string): Promise<Map<string, GearState>> {
  const reqs = await prisma.staffRequest.findMany({ where: { bookingId, status: { in: ["OFFEN", "ZUGESAGT"] }, position: { bringsGear: true } }, include: { gear: { where: { bundleChild: false }, orderBy: { sortOrder: "asc" } } } });
  const out = new Map<string, GearState>();
  // Bringt dieselbe Person etwas schon über eine andere Aufgabe im Job mit, fehlt es hier nicht
  const elsewhere = (r: (typeof reqs)[number], articleId: string) => reqs.filter((x) => x.id !== r.id && x.userId === r.userId).flatMap((x) => x.gear).filter((g) => g.articleId === articleId).reduce((n, g) => n + g.quantity, 0);
  for (const r of reqs) {
    const stock = await gearOf(r.userId, r.positionId!);
    const want = new Map(stock.map((s) => [s.articleId, s.quantity - elsewhere(r, s.articleId)] as const).filter(([, q]) => q > 0));
    const have = new Map<string, number>();
    for (const g of r.gear) if (g.articleId) have.set(g.articleId, (have.get(g.articleId) ?? 0) + g.quantity);
    out.set(r.id, {
      bringsGear: true,
      items: stock.map((s) => `${s.quantity}× ${s.article.name}`),
      inJob: r.gear.map((g) => `${g.quantity.toLocaleString("de-DE")}× ${g.name}`),
      stale: r.status === "ZUGESAGT" && (want.size !== have.size || [...want].some(([id, q]) => have.get(id) !== q)),
    });
  }
  return out;
}
