import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { geocodeMany, lookup } from "@/lib/geo";
import { fmtDay } from "@/lib/labels";
import MapView, { type MapPoint } from "@/app/backoffice/karte/MapView";
import { H } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Karte" };

export default async function AppMap() {
  const user = await requireUser();
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const reqs = await prisma.staffRequest.findMany({
    where: { userId: user.id, status: { in: ["OFFEN", "ZUGESAGT"] }, booking: { days: { some: { date: { gte: today } } } } },
    include: { booking: { include: { days: { orderBy: { date: "asc" } }, locationRef: true, series: { include: { series: true } } } } },
  });
  const q = (b: (typeof reqs)[number]["booking"]) => (b.locationRef ? [b.locationRef.street, [b.locationRef.zip, b.locationRef.city].filter(Boolean).join(" "), b.locationRef.country].filter(Boolean).join(", ") : b.eventLocation);
  const home = [[user.zip, user.city].filter(Boolean).join(" "), user.country].filter(Boolean).join(", ");
  const { points } = await geocodeMany([...reqs.map((r) => q(r.booking)), ...(user.city ? [home] : [])]);
  const out: MapPoint[] = [];
  for (const r of reqs) {
    const p = lookup(points, q(r.booking));
    if (!p) continue;
    const ok = r.status === "ZUGESAGT";
    out.push({ id: r.id, layer: ok ? "auftrag" : "anfrage", ...p, title: r.booking.eventName, sub: `${r.booking.days[0] ? fmtDay(r.booking.days[0].date) : ""} · ${r.task} · ${ok ? "zugesagt" : "offen"}`, href: `/app/projekt/${r.bookingId}`, color: ok ? "#16a34a" : "#f59e0b", series: r.booking.series.map((s) => s.series.code) });
  }
  const hp = user.city ? lookup(points, home) : null;
  if (hp) out.push({ id: "home", layer: "personal", ...hp, title: "Mein Wohnort", color: "#a855f7" });
  return (
    <div>
      <H>Karte meiner Einsätze</H>
      <div className="px-4">
        <MapView points={out} series={[]} />
        <p className="mt-2 text-xs text-neutral-500">Grün = zugesagt, gelb = Anfrage offen. Punkt antippen für Details.</p>
      </div>
    </div>
  );
}
