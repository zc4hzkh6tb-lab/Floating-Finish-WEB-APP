"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { gate, inApproval, permsOf } from "@/lib/gate";
import { cleanDesign } from "@/lib/design";
import { DESIGN_KEYS, baseDesign, loadStored, parseStored, type Stored } from "@/lib/designDb";

type Result = { ok: true; rev: number } | { ok: false; error: string };

/** Schreibt nur, wenn seit dem Laden niemand anderes gespeichert hat. */
async function write(key: string, value: Stored, baseRev: number): Promise<boolean> {
  const old = await prisma.setting.findUnique({ where: { key } });
  const oldRev = parseStored(old?.value, value.design)?.rev ?? 0;
  if (oldRev !== baseRev) return false;
  const json = JSON.stringify(value);
  if (!old) return (await prisma.setting.createMany({ data: [{ key, value: json }], skipDuplicates: true })).count === 1;
  return (await prisma.setting.updateMany({ where: { key, value: old.value }, data: { value: json } })).count === 1;
}

/** Entwurf sichern. Für Kunden ändert sich dadurch nichts, deshalb reicht auch das Recht „mit Genehmigung“. */
export async function saveDesignDraft(design: unknown, baseRev: number): Promise<Result> {
  const user = await requireBackoffice();
  const level = (await permsOf(user)).buchungstool;
  if (level !== "EDIT" && level !== "REQUEST") return { ok: false, error: "Dafür fehlt dir die Berechtigung." };
  const rev = Number(baseRev) + 1;
  const ok = await write(DESIGN_KEYS.draft, { rev, by: user.name, at: new Date().toISOString(), design: cleanDesign(design, await baseDesign()) }, Number(baseRev));
  return ok ? { ok: true, rev } : { ok: false, error: "Jemand anderes hat den Entwurf inzwischen gespeichert. Bitte die Seite neu laden, sonst geht dessen Arbeit verloren." };
}

/** Gestaltung für Kunden sichtbar machen. Die bisherige bleibt als letzte Version erhalten. */
export async function publishDesign(design: unknown, liveRev: number): Promise<Result> {
  await gate("buchungstool", "design.publishDesign", "Gestaltung der Kundenseiten veröffentlichen", design, liveRev);
  const user = await requireBackoffice();
  const { base, live } = await loadStored();
  const rev = Number(liveRev) + 1;
  const ok = await write(DESIGN_KEYS.live, { rev, by: user.name, at: new Date().toISOString(), design: cleanDesign(design, base) }, Number(liveRev));
  if (!ok) {
    const error = "Inzwischen wurde eine andere Gestaltung veröffentlicht. Bitte die Seite neu laden und prüfen.";
    if (inApproval()) throw new Error(error);
    return { ok: false, error };
  }
  const before = JSON.stringify(live ?? { rev: 0, by: "", at: "", design: base });
  await prisma.setting.upsert({ where: { key: DESIGN_KEYS.before }, update: { value: before }, create: { key: DESIGN_KEYS.before, value: before } });
  revalidatePath("/", "layout");
  return { ok: true, rev };
}
