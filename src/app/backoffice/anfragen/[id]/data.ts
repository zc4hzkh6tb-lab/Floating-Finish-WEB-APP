import { prisma } from "@/lib/db";
import { blockedAddons, jobFitInclude, jobRig } from "@/lib/addonFit";
import { seriesPerDay } from "@/lib/funding";
import { fmtDay } from "@/lib/labels";
import { checkSeries, plannedCameras } from "@/lib/seriesCheck";

export async function loadJob(id: string) {
  return prisma.bookingRequest.findUnique({
    where: { id },
    include: {
      days: { orderBy: { date: "asc" } },
      times: { orderBy: [{ date: "asc" }, { time: "asc" }] },
      package: { include: { ...jobFitInclude.package.include, includedAddons: { include: { addon: { include: { category: true } } } } } },
      series: { include: { series: true } },
      addons: { include: { addon: { include: { category: true } }, days: { include: { day: true } } }, orderBy: { addon: { sortOrder: "asc" } } },
      ledWall: true,
      events: { orderBy: { createdAt: "desc" } },
      staff: { include: { user: true, days: { include: { day: true } } }, orderBy: { createdAt: "asc" } },
      offers: { include: { items: true }, orderBy: { createdAt: "desc" } },
      positions: { select: { kind: true, packed: true } },
      materials: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { article: { include: { category: true } } } },
      plans: { orderBy: { updatedAt: "desc" } },
      checklists: { include: { items: { orderBy: { sortOrder: "asc" } } }, orderBy: { createdAt: "asc" } },
      chat: { include: { _count: { select: { messages: true } } } },
      documents: { orderBy: { createdAt: "desc" } },
      owner: true,
      eventTemplate: { select: { id: true, name: true, ...jobFitInclude.eventTemplate.select } },
      team: { include: { members: true, site: true } },
      organizerRef: true,
      locationRef: true,
    },
  });
}
export type Job = NonNullable<Awaited<ReturnType<typeof loadJob>>>;

/** Vorgaben aller Serien dieses Jobs gegen den aktuellen Stand geprüft. */
export function jobCheck(b: Job) {
  const included = new Set(b.package?.includedAddons.map((i) => i.addonId));
  const blocked = blockedAddons(b.package, jobRig(b));
  return checkSeries({
    series: b.series.map((x) => x.series),
    days: seriesPerDay(b.days, b.series.map((x) => x.series.code)),
    cameras: plannedCameras({
      days: b.days.map((d) => d.id),
      hasPackage: !!b.package,
      included: b.package?.includedCameras ?? b.package?.includedAddons.filter((i) => i.addon.category.group === "KAMERA" && !blocked.has(i.addonId)).length ?? 0,
      perspectives: b.perspectives,
      extras: b.addons.filter((a) => a.addon.category.group === "KAMERA" && !included.has(a.addonId) && !blocked.has(a.addonId)).map((a) => ({ dayIds: a.days.map((d) => d.dayId) })),
    }),
    speakers: b.speakers,
    done: b.seriesDone,
    dayName: (i) => fmtDay(b.days[i].date),
  });
}
