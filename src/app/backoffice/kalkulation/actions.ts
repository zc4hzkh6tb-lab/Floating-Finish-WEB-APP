"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { gate } from "@/lib/gate";
import { requireBackoffice } from "@/lib/auth";
import { crewRates, DEFAULTS_KEY, getRules, loadCatalog, materialChoices } from "@/lib/costingDb";
import { defaultsSchema, emptyPackage, GENERAL_FIELDS, KIND_FIELDS, KINDS, packageCalc, packageSchema, parseNum } from "@/lib/costing";
import { travelInfo } from "@/lib/logistics";
import { addPositions } from "../position-actions";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => { const v = parseNum(f.get(k)); return v == null || v < 0 ? null : v; };
const refresh = () => revalidatePath("/backoffice/kalkulation", "layout");

// ---------- Einzelgeräte ----------
/** Kalkulationswerte speichern; mit apply wird „Dein Mietpreis“ auch in den Artikel übernommen. */
export async function saveDevice(f: FormData) {
  const apply = f.get("apply") === "1";
  await gate("angebote", "costing.saveDevice", "Gerätekalkulation speichern", f);
  if (apply) await gate("material", "costing.saveDevice", "Mietpreis aus dem Kostenrechner übernehmen", f);
  await requireBackoffice();
  const articleId = str(f, "articleId");
  const data = Object.fromEntries(["newPrice", "residualPct", "lifeYears", "daysPerYear", "care", "maintenance", "repair", "other", "profitPct"].map((k) => [k, num(f, k)]));
  await prisma.costing.upsert({ where: { articleId }, update: data, create: { ...data, articleId } });
  const price = num(f, "price");
  if (apply && price != null) {
    await prisma.article.update({ where: { id: articleId }, data: { rentalPrice: price } });
    revalidatePath(`/backoffice/inventar/${articleId}`);
  }
  refresh();
}

/** Vorschläge der angekreuzten Artikel als Mietpreis übernehmen. */
export async function applySuggestions(f: FormData) {
  await gate("material", "costing.applySuggestions", "Preisvorschläge als Mietpreis übernehmen", f);
  await requireBackoffice();
  // Es zählt der Preis, der beim Ankreuzen auf dem Bildschirm stand
  const rows = f.getAll("pick").map((x) => String(x).split("|")).map(([id, p]) => ({ id, price: parseNum(p) }));
  await prisma.$transaction(rows.filter((r) => r.price != null).map((r) => prisma.article.updateMany({ where: { id: r.id }, data: { rentalPrice: r.price } })));
  refresh();
  revalidatePath("/backoffice/inventar", "layout");
}

// ---------- Sets und Anlagen ----------
export async function saveSet(f: FormData) {
  const [type, id] = str(f, "ref").split("-");
  const apply = f.get("apply") === "1";
  await gate("angebote", "costing.saveSet", "Setkalkulation speichern", f);
  if (apply && type === "a") await gate("material", "costing.saveSet", "Setpreis aus dem Kostenrechner übernehmen", f);
  await requireBackoffice();
  const price = num(f, "price");
  const data = { discountPct: num(f, "discountPct"), extraPurchase: num(f, "extraPurchase") };
  if (type === "r") {
    const rig = apply ? { ...data, price } : data;
    await prisma.costing.upsert({ where: { rigId: id }, update: rig, create: { ...rig, rigId: id } });
  } else {
    await prisma.costing.upsert({ where: { articleId: id }, update: data, create: { ...data, articleId: id } });
    if (apply && price != null) {
      await prisma.article.update({ where: { id }, data: { rentalPrice: price } });
      revalidatePath(`/backoffice/inventar/${id}`);
    }
  }
  refresh();
}

// ---------- Personal ----------
export async function saveCrewRates(f: FormData) {
  await gate("angebote", "costing.saveCrewRates", "Tagessätze speichern", f);
  await requireBackoffice();
  const ids = f.getAll("positionId").map(String);
  await prisma.$transaction(ids.map((positionId) => {
    const data = { dayCost: num(f, `cost_${positionId}`), dayPrice: num(f, `price_${positionId}`) };
    return prisma.crewRate.upsert({ where: { positionId }, update: data, create: { ...data, positionId } });
  }));
  refresh();
}

// ---------- Vorgaben ----------
export async function saveDefaults(f: FormData) {
  await gate("angebote", "costing.saveDefaults", "Vorgaben des Kostenrechners speichern", f);
  await requireBackoffice();
  const old = await getRules();
  // Leere oder ungültige Felder behalten ihren bisherigen Wert
  const parsed = defaultsSchema.safeParse({
    kinds: Object.fromEntries(KINDS.map((k) => [k, Object.fromEntries(KIND_FIELDS.map(([key]) => [key, num(f, `${k}_${key}`) ?? old.kinds[k][key]]))])),
    general: Object.fromEntries(GENERAL_FIELDS.map(([key]) => [key, num(f, `g_${key}`) ?? old.general[key]])),
  });
  if (!parsed.success) redirect("/backoffice/kalkulation/vorgaben?fehler=1");
  const value = JSON.stringify(parsed.data);
  await prisma.setting.upsert({ where: { key: DEFAULTS_KEY }, update: { value }, create: { key: DEFAULTS_KEY, value } });
  refresh();
  redirect("/backoffice/kalkulation/vorgaben");
}

// ---------- Pakete ----------
export async function createCalculation(f: FormData) {
  await gate("angebote", "costing.createCalculation", "Paketkalkulation anlegen", f);
  const user = await requireBackoffice();
  const bookingId = str(f, "bookingId") || null;
  const [catalog, booking] = await Promise.all([
    loadCatalog(),
    bookingId ? prisma.bookingRequest.findUnique({ where: { id: bookingId }, include: { days: true, staff: { where: { status: { in: ["OFFEN", "ZUGESAGT"] } }, include: { days: true, user: { include: { positions: true } } } } } }) : null,
  ]);
  const packageId = str(f, "packageId") || booking?.packageId || null;
  const pkg = packageId ? await prisma.package.findUnique({ where: { id: packageId } }) : null;
  const data = emptyPackage(catalog.rules);
  const rig = pkg?.rigId ? materialChoices(catalog).find((c) => c.ref === `r:${pkg.rigId}`) : null;
  if (rig) data.material.push({ ref: rig.ref, name: rig.name, quantity: 1, cost: rig.cost, price: rig.price });
  if (booking) {
    data.days = Math.min(60, Math.max(1, booking.days.length));
    data.nights = data.days;
    data.km = (await travelInfo(booking.id).catch(() => null))?.km ?? 0;
    const rates = await crewRates(catalog.rules);
    for (const s of booking.staff) {
      const rate = rates.find((r) => s.user.positions.some((p) => p.id === r.id));
      const cost = s.fee != null ? s.fee / Math.max(1, s.days.length) : (s.user.dayRate ?? rate?.cost ?? 0);
      // ohne ref: der echte Satz der Person soll nicht als Abweichung von den Stammwerten gelten
      data.crew.push({ ref: null, name: `${s.task} (${s.user.name})`.slice(0, 200), quantity: 1, cost, price: rate?.dayPrice ?? cost * (1 + catalog.rules.general.crewProfitPct / 100) });
    }
  }
  const name = str(f, "name") || (booking ? `Kalkulation ${booking.eventName}` : pkg ? `Paket ${pkg.name}` : "Neue Kalkulation");
  const c = await prisma.calculation.create({ data: { name, packageId: pkg?.id ?? null, bookingId: booking?.id ?? null, data: packageSchema.parse(data) as Prisma.InputJsonValue, createdBy: user.name } });
  redirect(`/backoffice/kalkulation/pakete/${c.id}`);
}

/** Speichern, auf Wunsch gleich ins Paket (Preis pro Tag) oder in den Job (Pauschale) übernehmen. */
export async function saveCalculation(f: FormData) {
  const target = str(f, "apply"); // "" | package | job
  await gate("angebote", "costing.saveCalculation", "Paketkalkulation speichern", f);
  if (target === "package") await gate("buchungstool", "costing.saveCalculation", "Paketpreis aus dem Kostenrechner übernehmen", f);
  if (target === "job") await gate("jobs", "costing.saveCalculation", "Kalkulierten Preis in den Job übernehmen", f);
  await requireBackoffice();
  const id = str(f, "calculationId");
  const data = packageSchema.parse(JSON.parse(str(f, "data")));
  const packageId = str(f, "packageId") || null;
  const bookingId = str(f, "bookingId") || null;
  const name = str(f, "name") || "Kalkulation";
  await prisma.calculation.update({ where: { id }, data: { name, packageId, bookingId, data: data as Prisma.InputJsonValue } });
  const { price, perDay } = packageCalc(data, (await getRules()).scale);
  refresh();
  if (target === "package" && packageId) {
    await prisma.package.update({ where: { id: packageId }, data: { price: Math.round(perDay * 100) / 100 } });
    revalidatePath("/backoffice/stammdaten/pakete");
    redirect(`/backoffice/kalkulation/pakete/${id}?ok=paket`);
  }
  if (target === "job" && bookingId) {
    await addPositions(bookingId, [{ kind: "RENT_FLAT", name, unit: "Paket", days: 1, unitPrice: Math.round(price * 100) / 100 }], null);
    redirect(`/backoffice/kalkulation/pakete/${id}?ok=job`);
  }
}

export async function duplicateCalculation(f: FormData) {
  await gate("angebote", "costing.duplicateCalculation", "Paketkalkulation kopieren", f);
  const user = await requireBackoffice();
  const c = await prisma.calculation.findUniqueOrThrow({ where: { id: str(f, "id") } });
  const copy = await prisma.calculation.create({ data: { name: `${c.name} (Kopie)`, packageId: c.packageId, data: c.data as Prisma.InputJsonValue, createdBy: user.name } });
  redirect(`/backoffice/kalkulation/pakete/${copy.id}`);
}
export async function deleteCalculation(f: FormData) {
  await gate("angebote", "costing.deleteCalculation", "Paketkalkulation löschen", f);
  await requireBackoffice();
  await prisma.calculation.delete({ where: { id: str(f, "id") } });
  redirect("/backoffice/kalkulation/pakete");
}
