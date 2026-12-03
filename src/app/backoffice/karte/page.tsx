import { permsOf, requireArea } from "@/lib/gate";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { mapPoints } from "@/lib/mapdata";
import { Page } from "../ui";
import MapView from "./MapView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Karte" };

export default async function MapPage({ searchParams }: { searchParams: Promise<{ jahr?: string }> }) {
  const { user } = await requireArea("jobs");
  const perms = await permsOf(user);
  const sp = await searchParams;
  const now = new Date().getFullYear();
  const year = Number(sp.jahr) || now;
  const [{ points, pending, missing }, series] = await Promise.all([mapPoints(year, perms.personal !== "NONE"), prisma.series.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } })]);
  return (
    <Page
      title={`Karte ${year}`}
      intro="Veranstaltungen mit Auftrag oder Anfrage, Serientermine ohne Auftrag, Team-Standorte und Personal (nur PLZ/Ort). Orte werden einmal über OpenStreetMap gesucht und gespeichert."
      actions={
        <div className="flex gap-2">
          {[now - 1, now, now + 1].map((y) => <Link key={y} href={`?jahr=${y}`} className={`btn-ghost !py-1.5 text-sm ${y === year ? "!border-amber-500 text-amber-300" : ""}`}>{y}</Link>)}
          <Link href={`/backoffice/termine?jahr=${year}`} className="btn-ghost !py-1.5 text-sm">Serientermine</Link>
        </div>
      }
    >
      <MapView points={points} series={series.map((s) => ({ code: s.code, color: s.color }))} />
      {pending > 0 && <p className="text-sm text-amber-300">{pending} Orte werden noch gesucht. Seite in ein paar Sekunden neu laden.</p>}
      {missing.length > 0 && (
        <details className="text-sm text-neutral-400">
          <summary className="cursor-pointer">{missing.length} Einträge ohne Kartenpunkt (Ort nicht gefunden oder noch nicht gesucht)</summary>
          <ul className="mt-1 list-inside list-disc text-xs">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
          <p className="mt-1 text-xs">Tipp: Ort genauer angeben (mit PLZ) oder im Job eine Location mit Adresse zuordnen.</p>
        </details>
      )}
    </Page>
  );
}
