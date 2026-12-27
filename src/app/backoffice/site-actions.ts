"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { gate, inApproval } from "@/lib/gate";
import { nextArticleNumber } from "@/lib/articles";
import { stockLevels } from "@/lib/stock";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const refresh = () => revalidatePath("/backoffice", "layout");

// ---------- Standorte ----------
export async function saveSite(f: FormData) {
  await gate("material", "site.saveSite", "Lagerort speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const name = str(f, "name");
  if (!name) return;
  const same = await prisma.site.findUnique({ where: { name } });
  if (same && same.id !== id) return; // Name schon vergeben
  const data = { name, street: opt(f, "street"), zip: opt(f, "zip"), city: opt(f, "city"), notes: opt(f, "notes"), sortOrder: parseInt(str(f, "sortOrder"), 10) || 0 };
  const teams = f.getAll("teams").map((t) => ({ id: String(t) }));
  if (id) await prisma.site.update({ where: { id }, data: { ...data, teams: { set: teams } } });
  else await prisma.site.create({ data: { ...data, teams: { connect: teams } } });
  refresh();
}

/** Standort löschen: Der Bestand bleibt erhalten und gilt wieder als nicht verteilt. */
export async function deleteSite(f: FormData) {
  await gate("material", "site.deleteSite", "Lagerort löschen", f);
  await requireBackoffice();
  await prisma.site.deleteMany({ where: { id: str(f, "id") } });
  refresh();
}

export type StockCell = { articleId: string; siteId: string; quantity: number };

/** Bestand auf Standorte verteilen. Es kann nicht mehr verteilt werden, als einzeln vorhanden ist. */
export async function saveDistribution(cells: StockCell[]): Promise<{ error?: string }> {
  const clean = cells.filter((c) => Number.isInteger(c.quantity) && c.quantity >= 0);
  if (!clean.length) return {};
  const [names, siteNames] = await Promise.all([
    prisma.article.findMany({ where: { id: { in: clean.map((c) => c.articleId) } }, select: { id: true, name: true } }).then((l) => new Map(l.map((a) => [a.id, a.name]))),
    prisma.site.findMany().then((l) => new Map(l.map((s) => [s.id, s.name]))),
  ]);
  const what = clean.slice(0, 8).map((c) => `${names.get(c.articleId) ?? "?"} → ${siteNames.get(c.siteId) ?? "?"}: ${c.quantity}`);
  await gate("material", "site.saveDistribution", `Bestand verteilen, ${what.join("; ")}${clean.length > 8 ? ` und ${clean.length - 8} weitere` : ""}`, clean);
  await requireBackoffice();
  const { stock, spread } = await stockLevels();
  const next = new Map<string, Map<string, number>>();
  for (const c of clean) {
    if (!names.has(c.articleId) || !siteNames.has(c.siteId)) continue;
    const row = next.get(c.articleId) ?? new Map(spread.get(c.articleId));
    next.set(c.articleId, row.set(c.siteId, c.quantity));
  }
  const problems: string[] = [];
  for (const [id, row] of next) {
    const sum = [...row.values()].reduce((a, b) => a + b, 0);
    const before = [...(spread.get(id)?.values() ?? [])].reduce((a, b) => a + b, 0);
    const max = stock.get(id)?.toSpread ?? 0;
    // Weniger als vorher ist immer erlaubt, damit sich eine zu hohe Verteilung schrittweise abbauen lässt
    if (sum > max && sum >= before) problems.push(`${names.get(id)}: ${sum} verteilt, aber nur ${max} vorhanden`);
  }
  if (problems.length) {
    const error = problems.slice(0, 5).join(". ");
    if (inApproval()) throw new Error(error);
    return { error };
  }
  await prisma.$transaction(
    clean.filter((c) => next.has(c.articleId) && siteNames.has(c.siteId)).map(({ articleId, siteId, quantity }) =>
      quantity === 0
        ? prisma.articleStock.deleteMany({ where: { articleId, siteId } })
        : prisma.articleStock.upsert({ where: { articleId_siteId: { articleId, siteId } }, update: { quantity }, create: { articleId, siteId, quantity } }),
    ),
  );
  refresh();
  return {};
}

// ---------- Platzhalter (Gerätearten) ----------
export async function savePlaceholder(f: FormData) {
  await gate("material", "site.savePlaceholder", "Platzhalter speichern", f);
  await requireBackoffice();
  const id = str(f, "id");
  const name = str(f, "name");
  if (!name) return;
  const price = parseFloat(str(f, "rentalPrice").replace(",", "."));
  const data = { name, rentalPrice: Number.isFinite(price) ? price : null, customerVisible: f.get("customerVisible") === "on" };
  if (id) await prisma.article.updateMany({ where: { id, placeholder: true }, data });
  else {
    const categoryId = opt(f, "categoryId");
    await prisma.article.create({ data: { ...data, categoryId, placeholder: true, quantity: 0, number: await nextArticleNumber(categoryId) } });
  }
  refresh();
}

/** Platzhalter löschen. Wird er noch verwendet, bleibt er, damit Anlagen und Jobs nicht unbemerkt leer werden. */
export async function deletePlaceholder(f: FormData) {
  await gate("material", "site.deletePlaceholder", "Platzhalter löschen", f);
  await requireBackoffice();
  await prisma.article.deleteMany({ where: { id: str(f, "id"), placeholder: true, rigItems: { none: {} }, addonItems: { none: {} }, templateItems: { none: {} }, positions: { none: {} } } });
  refresh();
}

/** Gerät einem Platzhalter zuordnen oder (ohne placeholderId) wieder lösen. */
export async function setStandsFor(f: FormData) {
  await gate("material", "site.setStandsFor", "Gerät einem Platzhalter zuordnen", f);
  await requireBackoffice();
  const placeholderId = opt(f, "placeholderId");
  if (placeholderId && !(await prisma.article.count({ where: { id: placeholderId, placeholder: true } }))) return;
  await prisma.article.updateMany({ where: { id: str(f, "articleId"), placeholder: false }, data: { standsForId: placeholderId } });
  refresh();
}

/** In Anlagen, Add-ons und Event-Vorlagen die fest eingetragenen Geräte durch den Platzhalter ersetzen. Gleiche Einträge werden zusammengezählt. */
export async function usePlaceholderEverywhere(f: FormData) {
  await gate("material", "site.usePlaceholderEverywhere", "Geräte durch Platzhalter ersetzen", f);
  await requireBackoffice();
  const id = str(f, "id");
  const ph = await prisma.article.findFirst({ where: { id, placeholder: true }, include: { devices: { select: { id: true } } } });
  if (!ph?.devices.length) return;
  const articleId = { in: [id, ...ph.devices.map((d) => d.id)] };
  await prisma.$transaction(async (tx) => {
    const merge = async <T extends { id: string; articleId: string; quantity: number; customerVisible?: boolean }>(rows: T[], owner: (r: T) => string, keep: (id: string, data: { articleId: string; quantity: number; customerVisible?: boolean }) => Promise<unknown>, drop: (ids: string[]) => Promise<unknown>) => {
      const groups = new Map<string, T[]>();
      for (const r of rows) groups.set(owner(r), [...(groups.get(owner(r)) ?? []), r]);
      for (const g of groups.values()) {
        if (g.every((r) => r.articleId === id)) continue;
        await drop(g.slice(1).map((r) => r.id));
        await keep(g[0].id, { articleId: id, quantity: g.reduce((n, r) => n + r.quantity, 0), ...(g[0].customerVisible === undefined ? {} : { customerVisible: g.some((r) => r.customerVisible) }) });
      }
    };
    await merge(await tx.rigItem.findMany({ where: { articleId } }), (r) => r.rigId, (rid, data) => tx.rigItem.update({ where: { id: rid }, data }), (ids) => tx.rigItem.deleteMany({ where: { id: { in: ids } } }));
    await merge(await tx.addonArticle.findMany({ where: { articleId } }), (r) => r.addonId, (rid, data) => tx.addonArticle.update({ where: { id: rid }, data }), (ids) => tx.addonArticle.deleteMany({ where: { id: { in: ids } } }));
    await merge(await tx.eventTemplateItem.findMany({ where: { articleId } }), (r) => r.templateId, (rid, data) => tx.eventTemplateItem.update({ where: { id: rid }, data: { articleId: data.articleId, quantity: data.quantity } }), (ids) => tx.eventTemplateItem.deleteMany({ where: { id: { in: ids } } }));
  });
  refresh();
  revalidatePath("/buchen");
}
