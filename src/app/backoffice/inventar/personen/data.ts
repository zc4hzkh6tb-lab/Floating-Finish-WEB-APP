import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { HoldingRow } from "./Holdings";

/** Daten für die Zuordnung von Material zu Personen, wahlweise nur für eine Person oder einen Artikel. */
export async function holdingData(where: Prisma.PersonStockWhereInput) {
  const [stock, positions, sites, articles] = await Promise.all([
    prisma.personStock.findMany({ where, include: { user: { select: { name: true } }, article: { select: { name: true, number: true } }, positions: { select: { id: true } } }, orderBy: [{ user: { name: "asc" } }, { article: { number: "asc" } }, { article: { name: "asc" } }] }),
    prisma.position.findMany({ where: { active: true, bringsGear: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    prisma.site.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    prisma.article.findMany({ where: { active: true, placeholder: false }, orderBy: [{ number: "asc" }, { name: "asc" }], select: { id: true, number: true, name: true } }),
  ]);
  const rows: HoldingRow[] = stock.map((s) => ({ articleId: s.articleId, article: s.article.name, number: s.article.number, userId: s.userId, user: s.user.name, quantity: s.quantity, positionIds: s.positions.map((p) => p.id) }));
  return { rows, positions, sites, articles };
}
