"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { DEFAULT_FUNDING, cleanFunding } from "@/lib/funding";
import { FUNDING_KEY } from "@/lib/fundingDb";
import { gate } from "@/lib/gate";
import { CONTACT_AREAS } from "@/lib/labels";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** „1.250,50“ und „1250.5“ → Zahl, leer → null */
const money = (f: FormData, k: string) => {
  const raw = str(f, k).replace(/[€\s]/g, "");
  if (!raw) return null;
  const v = Number(raw.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, "").replace(",", ".") : raw);
  return Number.isFinite(v) ? v : null;
};

const text = (f: FormData, k: string, max: number) => str(f, k).replace(/\r\n/g, "\n").slice(0, max) || null;
const show = () => revalidatePath("/", "layout");

/** Zuschuss und Vorgaben einer Serie. */
export async function saveSeriesFunding(f: FormData) {
  await gate("buchungstool", "funding.saveSeriesFunding", "Zuschuss und Vorgaben einer Serie ändern", f);
  await requireBackoffice();
  await prisma.series.update({
    where: { id: str(f, "id") },
    data: {
      funder: text(f, "funder", 60), rules: text(f, "rules", 2000), funds: f.get("funds") === "on",
      fundingAmounts: Object.fromEntries(DEFAULT_FUNDING.sizes.map((z) => [z.id, { first: money(f, `first_${z.id}`), next: money(f, `next_${z.id}`) }])),
    },
  });
  show();
}

/** Was der Job für diese Serie erfüllen muss. */
export async function saveSeriesChecks(f: FormData) {
  await gate("buchungstool", "funding.saveSeriesChecks", "Kontrolle einer Serie ändern", f);
  await requireBackoffice();
  const count = (k: string) => Math.min(99, Math.max(0, parseInt(str(f, k), 10) || 0)) || null;
  const items = [...new Set(str(f, "checkItems").split(/\r?\n/).map((l) => l.trim().slice(0, 200)).filter(Boolean))].slice(0, 30);
  await prisma.series.update({ where: { id: str(f, "id") }, data: { minCameras: count("minCameras"), minSpeakers: count("minSpeakers"), checkItems: items } });
  show();
}

/** Vorgabe im Job abhaken oder Ausnahme genehmigen, noch einmal = zurücknehmen. */
export async function toggleSeriesCheck(f: FormData) {
  await gate("jobs", "funding.toggleSeriesCheck", "Vorgabe im Job abhaken", f);
  const user = await requireBackoffice();
  const id = str(f, "bookingId");
  const key = str(f, "key").slice(0, 300);
  if (!key) return;
  const done = f.get("done") === "1";
  const b = await prisma.bookingRequest.findUniqueOrThrow({ where: { id }, select: { seriesDone: true } });
  await prisma.bookingRequest.update({ where: { id }, data: { seriesDone: done ? [...new Set([...b.seriesDone, key])] : b.seriesDone.filter((k) => k !== key) } });
  const [series, rule] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  const min = rule.match(/^(kameras|sprecher)>=(\d+)$/);
  const what = min ? `Ausnahme von „mindestens ${min[2]} ${min[1] === "kameras" ? "Kameras" : "Sprecher"}“ ${done ? "genehmigt" : "zurückgenommen"}` : `„${rule}“ ${done ? "abgehakt" : "wieder offen"}`;
  await prisma.bookingEvent.create({ data: { bookingId: id, text: `Vorgabe ${series}: ${what}`, actor: user.name } });
  revalidatePath(`/backoffice/anfragen/${id}`);
}

/** Regeln für alle Serien: Paketgrößen, mehrere Zuschüsse am selben Tag, Anzeige beim Kunden. */
export async function saveFunding(f: FormData) {
  await gate("buchungstool", "funding.saveFunding", "Regeln für Zuschüsse ändern", f);
  await requireBackoffice();
  const packages = await prisma.package.findMany({ select: { id: true, code: true } });
  const { sameDay, show: view, sizes, packages: map } = cleanFunding({
    sameDay: str(f, "sameDay"),
    show: str(f, "show"),
    sizes: DEFAULT_FUNDING.sizes.map(({ id }) => ({ id, name: str(f, `name_${id}`) })),
    packages: Object.fromEntries(packages.map((p) => [p.code, str(f, `size_${p.id}`)])),
  });
  const value = JSON.stringify({ sameDay, show: view, sizes, packages: map });
  await prisma.setting.upsert({ where: { key: FUNDING_KEY }, update: { value }, create: { key: FUNDING_KEY, value } });
  show();
}

export async function saveSeriesContact(f: FormData) {
  await gate("buchungstool", "funding.saveSeriesContact", "Ansprechpartner einer Serie speichern", f);
  await requireBackoffice();
  const seriesId = str(f, "seriesId");
  const name = text(f, "name", 120);
  if (!name) return;
  const data = { area: Object.hasOwn(CONTACT_AREAS, str(f, "area")) ? str(f, "area") : "SONSTIGES", name, email: text(f, "email", 200), phone: text(f, "phone", 60), note: text(f, "note", 300) };
  const id = str(f, "id");
  if (id) await prisma.seriesContact.updateMany({ where: { id, seriesId }, data });
  else await prisma.seriesContact.create({ data: { ...data, seriesId } });
  show();
}
export async function deleteSeriesContact(f: FormData) {
  await gate("buchungstool", "funding.deleteSeriesContact", "Ansprechpartner einer Serie löschen", f);
  await requireBackoffice();
  await prisma.seriesContact.deleteMany({ where: { id: str(f, "id") } });
  show();
}
