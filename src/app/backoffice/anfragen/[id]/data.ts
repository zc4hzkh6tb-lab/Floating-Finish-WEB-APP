import { prisma } from "@/lib/db";
import { jobFitInclude } from "@/lib/addonFit";

export async function loadJob(id: string) {
  return prisma.bookingRequest.findUnique({
    where: { id },
    include: {
      days: { orderBy: { date: "asc" } },
      times: { orderBy: [{ date: "asc" }, { time: "asc" }] },
      package: { include: { ...jobFitInclude.package.include, includedAddons: { include: { addon: true } } } },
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
