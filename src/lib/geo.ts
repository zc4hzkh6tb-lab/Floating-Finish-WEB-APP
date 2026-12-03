import "server-only";
import { prisma } from "./db";

export type GeoPoint = { lat: number; lng: number };

const norm = (q: string) => q.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Adressen in Koordinaten umwandeln (OpenStreetMap Nominatim). Ergebnisse werden in GeoCache gespeichert,
 * damit jede Adresse nur einmal nachgeschlagen wird. Pro Aufruf höchstens `budget` neue Abfragen (1 pro Sekunde laut Nutzungsregeln).
 */
export async function geocodeMany(queries: string[], budget = 6): Promise<{ points: Map<string, GeoPoint | null>; pending: number }> {
  const keys = [...new Set(queries.map(norm).filter((q) => q.length > 2))];
  const cached = await prisma.geoCache.findMany({ where: { query: { in: keys } } });
  const points = new Map<string, GeoPoint | null>(cached.map((c) => [c.query, c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng } : null]));
  const missing = keys.filter((k) => !points.has(k));
  let used = 0;
  for (const q of missing) {
    if (used >= budget) break;
    if (used > 0) await new Promise((r) => setTimeout(r, 1100));
    used++;
    let pt: GeoPoint | null = null;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, {
        headers: { "User-Agent": "FloatingFinish-Backoffice/1.0", "Accept-Language": "de" },
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      if (!res.ok) continue; // später erneut versuchen
      const j = (await res.json()) as { lat: string; lon: string }[];
      if (j[0]) pt = { lat: Number(j[0].lat), lng: Number(j[0].lon) };
    } catch {
      continue; // Netzwerkfehler: nicht speichern, beim nächsten Mal erneut
    }
    await prisma.geoCache.upsert({ where: { query: q }, create: { query: q, lat: pt?.lat ?? null, lng: pt?.lng ?? null }, update: { lat: pt?.lat ?? null, lng: pt?.lng ?? null } });
    points.set(q, pt);
  }
  return { points, pending: missing.length - used };
}

export const lookup = (points: Map<string, GeoPoint | null>, q: string) => points.get(norm(q)) ?? null;

/** Koordinaten von Hand setzen (z. B. wenn die Suche den Ort nicht findet). */
export async function setGeo(query: string, lat: number, lng: number) {
  const q = norm(query);
  await prisma.geoCache.upsert({ where: { query: q }, create: { query: q, lat, lng }, update: { lat, lng } });
}
