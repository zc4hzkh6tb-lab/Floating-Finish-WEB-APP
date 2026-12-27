// Welche Add-ons passen? Gesperrt ist, was das Paket ausschließt oder was mit der Anlage technisch nicht geht.
import type { Prisma } from "@prisma/client";

type Exclusions = { excludedAddons: { addonId: string }[] };
type RigFit = Exclusions & { id: string; name: string };

/** Was geladen sein muss, um die Sperren eines Jobs zu bestimmen. */
export const jobFitInclude = {
  package: { include: { excludedAddons: true, rig: { include: { excludedAddons: true } } } },
  eventTemplate: { select: { packageId: true, rig: { include: { excludedAddons: true } } } },
} satisfies Prisma.BookingRequestInclude;

/** IDs der gesperrten Add-ons. */
export function blockedAddons(pkg: Exclusions | null | undefined, rig: Exclusions | null | undefined): Set<string> {
  return new Set([...(pkg?.excludedAddons ?? []), ...(rig?.excludedAddons ?? [])].map((e) => e.addonId));
}

/**
 * Anlage eines Jobs: die der Event-Vorlage, sonst die des Pakets.
 * Wurde nach der Vorlage ein anderes Paket gewählt, zählt dessen Anlage.
 */
export function jobRig<R extends RigFit>(b: { packageId: string | null; package: { rig: R | null } | null; eventTemplate: { packageId: string | null; rig: R | null } | null }): R | null {
  const t = b.eventTemplate;
  if (t?.rig && (!t.packageId || t.packageId === b.packageId)) return t.rig;
  return b.package?.rig ?? null;
}

type WithAddon = { addon: { code: string } }[];
/** Add-on-Codes eines Pakets für die Buchungsseite. Die Anlage gewinnt: Was mit ihr nicht geht, ist auch nicht „im Paket enthalten“. */
export function packageAddons(p: { includedAddons: WithAddon; excludedAddons: WithAddon; rig: { excludedAddons: WithAddon } | null }) {
  const excludedAddonCodes = [...new Set([...p.excludedAddons, ...(p.rig?.excludedAddons ?? [])].map((e) => e.addon.code))];
  return { includedAddonCodes: p.includedAddons.map((i) => i.addon.code).filter((c) => !excludedAddonCodes.includes(c)), excludedAddonCodes };
}
