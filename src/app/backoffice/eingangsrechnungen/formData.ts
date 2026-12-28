import "server-only";
import { prisma } from "@/lib/db";

/** Auswahllisten für das Formular: Jobs (neueste zuerst), Artikel und Lieferanten. */
export async function formOptions() {
  const [jobs, articles, suppliers] = await Promise.all([
    prisma.bookingRequest.findMany({ where: { status: { notIn: ["SCHNELLANFRAGE", "ANFRAGE"] } }, select: { id: true, number: true, eventName: true, days: { select: { date: true }, orderBy: { date: "asc" }, take: 1 } } }),
    prisma.article.findMany({ where: { active: true, placeholder: false }, orderBy: { name: "asc" }, select: { id: true, name: true, number: true } }),
    prisma.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { name: true } }),
  ]);
  const time = (j: (typeof jobs)[number]) => +(j.days[0]?.date ?? 0);
  return {
    jobs: jobs.sort((a, b) => time(b) - time(a) || b.number - a.number).map((j) => ({ id: j.id, label: `#${j.number} ${j.eventName}${j.days[0] ? `, ${j.days[0].date.toLocaleDateString("de-DE", { timeZone: "UTC" })}` : ""}` })),
    articles: articles.map((a) => ({ id: a.id, label: `${a.number ? `${a.number} ` : ""}${a.name}` })),
    suppliers: suppliers.map((s) => s.name),
  };
}
