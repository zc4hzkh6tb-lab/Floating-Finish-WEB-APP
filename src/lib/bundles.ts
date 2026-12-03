import "server-only";
import { prisma } from "./db";

export const unitVolumeL = (a: { lengthCm: number | null; widthCm: number | null; heightCm: number | null }) => (a.lengthCm && a.widthCm && a.heightCm ? (a.lengthCm * a.widthCm * a.heightCm) / 1000 : null);

/** Bundle: Summe aus den Teilen (Gewicht, Volumen, Leistung) und wie oft es sich aus dem Bestand zusammenstellen lässt. */
export async function bundleStats(bundleId: string) {
  const items = await prisma.bundleItem.findMany({ where: { bundleId }, orderBy: { sortOrder: "asc" }, include: { article: { include: { units: { select: { status: true } } } } } });
  let weight = 0;
  let volume = 0;
  let power = 0;
  let missing = 0;
  let possible = Infinity;
  for (const i of items) {
    const a = i.article;
    if (a.weightKg == null) missing++;
    weight += (a.weightKg ?? 0) * i.quantity;
    volume += (unitVolumeL(a) ?? 0) * i.quantity;
    power += (a.powerW ?? 0) * i.quantity;
    const have = a.quantity - a.units.filter((u) => u.status === "DEFEKT" || u.status === "REPARATUR" || u.status === "AUSGEMUSTERT").length;
    possible = Math.min(possible, Math.floor(have / i.quantity));
  }
  return { items, weight, volume, power, missing, possible: items.length ? possible : 0 };
}
