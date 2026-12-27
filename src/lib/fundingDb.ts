import "server-only";
import { prisma } from "./db";
import { cleanFunding, fundingFor, seriesPerDay, type FundingConfig } from "./funding";
import { fmtDay } from "./labels";

export const FUNDING_KEY = "subvention";

/** Allgemeine Regeln aus den Einstellungen, Beträge und Vorgaben aus den Serien. */
export async function loadFunding(): Promise<FundingConfig> {
  const [row, list] = await Promise.all([prisma.setting.findUnique({ where: { key: FUNDING_KEY } }), prisma.series.findMany({ select: { code: true, funder: true, rules: true, funds: true, fundingAmounts: true } })]);
  let general = {};
  try {
    general = row ? JSON.parse(row.value) : {};
  } catch {
    /* unlesbar: Standard */
  }
  return cleanFunding({ ...general, series: Object.fromEntries(list.map((s) => [s.code, { funder: s.funder, rules: s.rules, funds: s.funds, amounts: s.fundingAmounts ?? {} }])) });
}

export const fundingName = (funder: string) => `Subvention ${funder}`;

/** Subventionen, die einem Job nach den Einstellungen zustehen, eine Zeile je Verband. */
export async function jobFunding(bookingId: string) {
  const [c, b] = await Promise.all([
    loadFunding(),
    prisma.bookingRequest.findUniqueOrThrow({ where: { id: bookingId }, select: { package: { select: { code: true } }, series: { select: { series: { select: { code: true } } } }, days: { orderBy: { date: "asc" }, select: { date: true, seriesCodes: true } } } }),
  ]);
  const r = fundingFor(c, b.package?.code, seriesPerDay(b.days, b.series.map((s) => s.series.code)));
  return {
    total: r.total,
    lines: r.parts.map((p) => ({ name: fundingName(p.funder), description: `für ${p.days.map((i) => fmtDay(b.days[i].date)).join(", ")}`, amount: p.amount })),
    /** Namen aller Zeilen, die das System verwaltet; andere Zuschüsse sind von Hand eingetragen */
    names: Object.values(c.series).map((s) => fundingName(s.funder)),
  };
}
