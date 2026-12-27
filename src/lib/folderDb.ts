import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { jobFitInclude, jobRig } from "./addonFit";
import { categoryTree } from "./articles";
import { LED_PLACEMENTS, ledOnSiteNeeds, type LedPlacement } from "./booking";
import { fill } from "./bookingTexts";
import { loadBookingTexts } from "./bookingTextsDb";
import { loadDesign } from "./designDb";
import { imageUrl } from "./design";
import { MAX_SUMMARY, cleanFolderConfig, type Connection, type Folder, type FolderConfig, type PartKey } from "./folder";
import { eur, fmtDay, lineSum } from "./labels";
import { CONNECTION_SHAPES } from "./needs";
import type { PlanData } from "./plan";
import { planLayer } from "./planIcons";
import { customerName } from "./positions";
import { getSettings } from "./settings";

export const FOLDER_KEY = "mappe";

export async function loadFolderConfig(): Promise<FolderConfig> {
  const row = await prisma.setting.findUnique({ where: { key: FOLDER_KEY } });
  try {
    return cleanFolderConfig(row ? JSON.parse(row.value) : null);
  } catch {
    return cleanFolderConfig(null);
  }
}

export type FolderLook = { logo: string | null; logoText: string; documentLogo: string | null; cover: string | null; accent: string; letterhead: string | null };

/** Aussehen: Logo, Farbe und Titelbild kommen aus der Gestaltung, damit sie nur einmal gepflegt werden. */
export async function loadFolderLook(): Promise<FolderLook> {
  const [c, d, s] = await Promise.all([loadFolderConfig(), loadDesign(), getSettings()]);
  const hero = d.pages.start.find((b) => b.type === "hero" && !b.hidden)?.data.image;
  const cover = c.cover === "gestaltung" ? (typeof hero === "string" ? hero : "") : c.cover;
  return {
    logo: c.showLogo && d.logo ? imageUrl(d.logo) : null,
    documentLogo: c.logoOnDocuments && d.logo ? imageUrl(d.logo) : null,
    logoText: d.logoText || s.firma_name,
    cover: cover ? imageUrl(cover) : null,
    accent: d.accent,
    letterhead: c.letterhead && s.briefpapier_url ? s.briefpapier_url : null,
  };
}

const INCLUDE = {
  items: { orderBy: { position: "asc" as const } },
  booking: {
    include: {
      days: { orderBy: { date: "asc" as const } },
      organizerRef: true,
      ledWall: true,
      needs: { orderBy: [{ sortOrder: "asc" as const }, { id: "asc" as const }] },
      plans: { where: { visibleToCustomer: true }, orderBy: { createdAt: "asc" as const } },
      addons: { include: { addon: { include: { articles: { where: { customerVisible: true }, include: { article: { include: { standsFor: { select: { name: true } } } } } } } } }, orderBy: { addon: { sortOrder: "asc" as const } } },
      package: { include: { excludedAddons: true, rig: { include: { excludedAddons: true, items: { where: { customerVisible: true }, include: { article: { include: { standsFor: { select: { name: true } } } } } } } } } },
      eventTemplate: { select: { packageId: true, rig: { include: { excludedAddons: true, items: { where: { customerVisible: true }, include: { article: { include: { standsFor: { select: { name: true } } } } } } } } } },
      positions: { orderBy: { sortOrder: "asc" as const }, include: { article: { include: { standsFor: { select: { name: true } } } }, placeholder: { select: { name: true, categoryId: true } } } },
    },
  },
} satisfies Prisma.OfferInclude;
type Full = Prisma.OfferGetPayload<{ include: typeof INCLUDE }>;

/** Plan für den Kunden: ohne ausgeblendete Ebenen und ohne interne Geräte- und Artikelangaben. */
export function customerPlan(raw: unknown): { data: PlanData; connections: Connection[] } {
  const d = (raw ?? {}) as PlanData;
  const hidden = new Set(d.hidden ?? []);
  const items = (d.items ?? []).filter((i) => !hidden.has(planLayer(i.shape))).map(({ devices, section, ...i }) => { void devices; void section; return i; });
  const lines = hidden.has("Kabel & Linien") ? [] : (d.lines ?? []).map(({ articleId, section, from, to, fromSlot, toSlot, ...l }) => { void articleId; void section; void from; void to; void fromSlot; void toSlot; return l; });
  const connections = items
    .filter((i) => i.shape && CONNECTION_SHAPES[i.shape])
    .map((i) => ({ area: CONNECTION_SHAPES[i.shape!], label: i.label ?? "", name: i.name }))
    .sort((a, b) => a.area.localeCompare(b.area) || a.label.localeCompare(b.label, "de", { numeric: true }));
  return { data: { bg: d.bg, scale: d.scale, zones: hidden.has("Strecke") ? [] : (d.zones ?? []), items, lines, legend: "below" }, connections };
}

/** Material für den Kunden: sichtbare Geräte und alles, was einzeln berechnet wird. Kleinteile und Kabel bleiben intern. */
async function customerMaterial(b: Full["booking"]): Promise<Folder["material"]> {
  const tree = await categoryTree();
  const root = (id: string | null | undefined) => {
    let n = id ? tree.byId.get(id) : undefined;
    while (n?.parentId) n = tree.byId.get(n.parentId);
    return n?.name ?? "Weitere Leistungen";
  };
  const groups = new Map<string, Map<string, { name: string; quantity: number; unit: string }>>();
  const add = (group: string, name: string, quantity: number, unit: string) => {
    if (quantity <= 0) return;
    const g = groups.get(group) ?? new Map();
    const key = `${name}|${unit}`;
    const cur = g.get(key) ?? { name, quantity: 0, unit };
    cur.quantity += quantity;
    g.set(key, cur);
    groups.set(group, g);
  };
  const rig = jobRig(b);
  const listed = [...(rig?.items ?? []), ...b.addons.flatMap((a) => a.addon.articles)];
  const visible = new Set(listed.flatMap((i) => [i.articleId, i.article.standsForId].filter((x): x is string => !!x)));
  const hidden = new Set<string>();
  for (const p of b.positions) if (p.hidden || (p.parentId && hidden.has(p.parentId))) hidden.add(p.id);
  let fromPositions = false;
  for (const p of b.positions) {
    if (p.kind !== "ARTICLE" && p.kind !== "RENT_FREE" && p.kind !== "SERVICE") continue;
    fromPositions ||= p.kind === "ARTICLE" && p.includedQty > 0;
    if (hidden.has(p.id) || p.bundleChild) continue;
    const show = p.kind !== "ARTICLE" || p.unitPrice > 0 || p.article?.customerVisible || (p.articleId && visible.has(p.articleId)) || (p.placeholderId && visible.has(p.placeholderId));
    if (show) add(root(p.article?.categoryId ?? p.placeholder?.categoryId), customerName(p), p.quantity, p.unit);
  }
  // Ohne importierte Anlage zählen deren sichtbare Teile und die der Add-ons
  if (!fromPositions) {
    const have = new Set([...groups.values()].flatMap((g) => [...g.values()].map((x) => x.name)));
    for (const i of listed) {
      const name = i.article.standsFor?.name ?? i.article.name;
      if (!have.has(name)) add(root(i.article.categoryId), name, i.quantity, i.article.unit);
    }
  }
  const order = tree.roots.map((r) => r.name);
  const pos = (g: string) => (order.includes(g) ? order.indexOf(g) : 999);
  return [...groups].sort(([a], [z]) => pos(a) - pos(z)).map(([group, items]) => ({ group, items: [...items.values()] }));
}

export const offerSum = (o: { vatRate: number; items: Parameters<typeof lineSum>[0][] }) => {
  const net = o.items.reduce((n, i) => n + lineSum(i), 0);
  return { net, vat: (net * o.vatRate) / 100, gross: net * (1 + o.vatRate / 100) };
};

/** Aktueller Inhalt der Mappe zu einem Angebot. */
export async function buildFolder(offerId: string): Promise<Folder | null> {
  const o = await prisma.offer.findUnique({ where: { id: offerId }, include: INCLUDE });
  if (!o) return null;
  const b = o.booking;
  const [c, s, sizes, playouts] = await Promise.all([loadFolderConfig(), getSettings(), prisma.ledSize.findMany(), prisma.ledPlayoutOption.findMany()]);
  const org = b.organizerRef;
  const days = b.days.map((d) => `${fmtDay(d.date)} ${d.startTime}–${d.endTime}`);

  const addons = b.addons.map((a) => a.addon.name);
  const vars = {
    veranstaltung: b.eventName, ort: b.eventLocation, veranstalter: b.organizer, termin: b.days.map((d) => fmtDay(d.date)).join(", "),
    paket: b.package ? `das Paket ${b.package.name}` : "ein individuelles Paket", paketbeschreibung: (b.package?.description ?? "").trim().replace(/([^.!?])$/, "$1."), addons: addons.length ? `Dazu kommen: ${addons.join(", ")}.` : "",
  };
  const auto = fill(c.summary, vars).replace(/ {2,}/g, " ").trim();

  let led: Folder["led"] = null;
  if (b.ledWall) {
    const w = b.ledWall;
    const size = sizes.find((x) => x.label === w.size);
    const rows: [string, string | null | undefined][] = [
      ["Anzahl", String(w.count)],
      ["Größe je Wand", w.size],
      ["Standort", w.placements.map((p) => LED_PLACEMENTS[p as LedPlacement] ?? p).join(", ")],
      ["Strom je Wand", size?.power ?? "wird noch abgestimmt"],
      ["Ballast je Wand", w.hasMount ? "stellt der Auftraggeber passend zum eigenen Ständerwerk" : (size?.ballast ?? "wird noch abgestimmt")],
      ["Ständerwerk", w.hasMount ? `vom Auftraggeber${w.mountInfo ? `: ${w.mountInfo}` : ""}` : "bringen wir mit"],
      ["Inhalt auf der Wand", playouts.find((p) => p.code === b.ledPlayout)?.name],
    ];
    led = { rows: rows.filter((r): r is [string, string] => !!r[1]), terms: w.hasMount ? w.mountTerms : null };
  }
  const plans = b.plans.map((p) => ({ id: p.id, name: p.name, ...customerPlan(p.data) }));
  const material = await customerMaterial(b);
  const filled: Record<PartKey, boolean> = { beistellung: b.needs.length > 0, angebot: true, material: material.length > 0, plan: plans.length > 0, led: !!led };
  // Preise lassen sich nicht ausblenden: Ohne sie wäre unklar, was bestätigt wird
  const parts = c.parts.filter((p) => filled[p.key] && (p.key === "angebot" || (p.on && !o.folderHidden.includes(p.key)))).map(({ key, title }) => ({ key, title }));
  const on = (k: PartKey) => parts.some((p) => p.key === k);

  const folder: Folder = {
    title: c.title,
    summary: (o.summary?.trim() || auto).slice(0, MAX_SUMMARY),
    offer: {
      number: o.number, title: o.title, variant: o.variant, intro: o.intro, outro: o.outro, vatRate: o.vatRate,
      date: o.createdAt.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" }), validUntil: o.validUntil ? fmtDay(o.validUntil) : null,
      items: o.items.map(({ id, kind, level, name, description, quantity, unit, unitPrice, discount }) => ({ id, kind, level, name, description, quantity, unit, unitPrice, discount })),
    },
    job: {
      number: b.number, eventName: b.eventName, organizer: b.organizer, location: b.eventLocation, days,
      contact: [b.contactName, b.contactPhone, b.contactEmail].filter(Boolean).join(" · "),
      recipient: org ? [org.name, org.contactName, org.street, [org.zip, org.city].filter(Boolean).join(" "), org.country].filter((x): x is string => !!x) : [b.organizer, b.contactName],
    },
    company: { name: s.firma_name, address: s.firma_adresse, contact: s.firma_kontakt, bank: s.firma_bank },
    parts,
    needs: on("beistellung") ? b.needs.map(({ area, name, amount, place }) => ({ area, name, amount, place })) : [],
    material: on("material") ? material : [],
    plans: on("plan") ? plans : [],
    led: on("led") ? led : null,
    confirmTitle: c.confirmTitle,
    confirmText: fill(c.confirmText, { angebot: `A-${o.number}`, summe: `${eur(offerSum(o).gross)} brutto` }),
  };
  // Genau das, was auch gespeichert wird (ohne undefined)
  return JSON.parse(JSON.stringify(folder));
}

const stable = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(stable).join(",")}]` : v && typeof v === "object" ? `{${Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join(",")}}` : JSON.stringify(v);

/** Prüfsumme des Inhalts. Zeigt, ob der Kunde wirklich den aktuellen Stand bestätigt. */
export const folderHash = (f: Folder) => createHash("sha256").update(stable(f)).digest("hex");

/** Passende Beistellungen in den Job übernehmen. Vorhandene Zeilen bleiben unverändert. */
export async function suggestNeeds(bookingId: string) {
  const [b, templates, texts] = await Promise.all([
    prisma.bookingRequest.findUniqueOrThrow({ where: { id: bookingId }, include: { ledWall: true, addons: true, needs: true, ...jobFitInclude } }),
    prisma.needTemplate.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    loadBookingTexts(),
  ]);
  const have = new Set(b.needs.map((n) => n.source));
  const rows = templates
    .filter((t) => (!t.ledOnly || b.ledWall) && (!t.packageId || t.packageId === b.packageId) && (!t.addonId || b.addons.some((a) => a.addonId === t.addonId)))
    .map((t) => ({ area: t.area, name: t.name, amount: t.amount, place: t.place, source: t.id }));
  if (b.ledWall) {
    const size = await prisma.ledSize.findUnique({ where: { label: b.ledWall.size } });
    ledOnSiteNeeds(b.ledWall, texts, size).forEach((name, i) => rows.push({ area: "LED", name, amount: null, place: null, source: `led:${i}` }));
  }
  const start = Math.max(0, ...b.needs.map((n) => n.sortOrder));
  const fresh = rows.filter((r) => !have.has(r.source));
  if (fresh.length) await prisma.jobNeed.createMany({ data: fresh.map((r, i) => ({ ...r, bookingId, sortOrder: start + i + 1 })) });
  return fresh.length;
}
