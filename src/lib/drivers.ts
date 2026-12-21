import "server-only";
import { prisma } from "./db";
import { crewConflicts } from "./crew";

// Klassen, die andere einschließen (EU-Führerschein)
const COVERS: Record<string, string[]> = {
  BE: ["B"],
  C1: ["B"],
  C1E: ["C1", "BE", "B"],
  C: ["C1", "B"],
  CE: ["C", "C1E", "C1", "BE", "B"],
};
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Darf jemand mit diesen Klassen ein Fahrzeug mit der benötigten Klasse fahren? */
export function licenseOk(needed: string | null | undefined, own: string[]): boolean {
  if (!needed) return true;
  const n = norm(needed);
  return own.some((o) => norm(o) === n || (COVERS[norm(o)] ?? []).includes(n));
}

export type DriverStatus = "ZUGESAGT" | "OFFEN" | "KEINE" | "ABGESAGT";
export type Driver = { id: string; name: string; status: DriverStatus; licenses: string[]; conflicts: string[] };

/** Alle aktiven Personen mit Führerscheinen und ihrer Antwort auf die Anfragen zu diesem Job. */
export async function jobDrivers(bookingId: string): Promise<Driver[]> {
  const [users, conflicts] = await Promise.all([
    prisma.user.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, licenses: { select: { name: true } }, staffRequests: { where: { bookingId }, select: { status: true } } },
    }),
    crewConflicts(bookingId),
  ]);
  return users.map((u) => {
    const has = (s: string) => u.staffRequests.some((r) => r.status === s);
    return {
      id: u.id,
      name: u.name,
      status: has("ZUGESAGT") ? "ZUGESAGT" : has("OFFEN") ? "OFFEN" : has("ABGESAGT") ? "ABGESAGT" : "KEINE",
      licenses: u.licenses.map((l) => l.name),
      conflicts: conflicts.get(u.id) ?? [],
    };
  });
}

/** Warum jemand das Fahrzeug bei diesem Job nicht fahren kann, sonst null. */
export function driverBlock(d: Driver, needed: string | null | undefined): string | null {
  if (d.status === "ABGESAGT") return "hat abgesagt";
  if (!licenseOk(needed, d.licenses)) return `kein Führerschein ${needed}`;
  return null;
}
