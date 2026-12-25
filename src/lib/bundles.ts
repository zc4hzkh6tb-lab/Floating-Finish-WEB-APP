import "server-only";
import { prisma } from "./db";
import { stockLevels } from "./stock";

export const unitVolumeL = (a: { lengthCm: number | null; widthCm: number | null; heightCm: number | null }) => (a.lengthCm && a.widthCm && a.heightCm ? (a.lengthCm * a.widthCm * a.heightCm) / 1000 : null);

/** Set: Summe aus den Teilen (Gewicht, Volumen, Leistung) und Bestand (loses Set: wie oft es sich zusammenstellen lässt). */
export async function bundleStats(bundleId: string) {
  const [items, { stock }] = await Promise.all([
    prisma.bundleItem.findMany({ where: { bundleId }, orderBy: { sortOrder: "asc" }, include: { article: true } }),
    stockLevels(),
  ]);
  let weight = 0;
  let volume = 0;
  let power = 0;
  let missing = 0;
  for (const i of items) {
    const a = i.article;
    if (a.weightKg == null) missing++;
    weight += (a.weightKg ?? 0) * i.quantity;
    volume += (unitVolumeL(a) ?? 0) * i.quantity;
    power += (a.powerW ?? 0) * i.quantity;
  }
  return { items, weight, volume, power, missing, stock };
}
