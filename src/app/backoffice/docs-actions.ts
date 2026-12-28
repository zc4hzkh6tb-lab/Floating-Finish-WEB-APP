"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireBackoffice } from "@/lib/auth";
import { writeStored } from "@/lib/designDb";
import { cleanDocDesign } from "@/lib/docDesign";
import { DOC_DESIGN_KEYS, baseDocDesign, loadStoredDocs } from "@/lib/docDesignDb";
import { gate, inApproval, permsOf } from "@/lib/gate";

type Result = { ok: true; rev: number } | { ok: false; error: string };

/** Entwurf sichern. An den Dokumenten ändert sich dadurch nichts, deshalb reicht auch das Recht „mit Genehmigung“. */
export async function saveDocsDraft(design: unknown, baseRev: number): Promise<Result> {
  const user = await requireBackoffice();
  const level = (await permsOf(user)).einstellungen;
  if (level !== "EDIT" && level !== "REQUEST") return { ok: false, error: "Dafür fehlt dir die Berechtigung." };
  const rev = Number(baseRev) + 1;
  const ok = await writeStored(DOC_DESIGN_KEYS.draft, { rev, by: user.name, at: new Date().toISOString(), design: cleanDocDesign(design, await baseDocDesign()) }, Number(baseRev));
  return ok ? { ok: true, rev } : { ok: false, error: "Jemand anderes hat den Entwurf inzwischen gespeichert. Bitte die Seite neu laden, sonst geht dessen Arbeit verloren." };
}

/** Gestaltung für alle Dokumente übernehmen. Die bisherige bleibt als letzte Version erhalten. */
export async function publishDocs(design: unknown, liveRev: number): Promise<Result> {
  await gate("einstellungen", "docs.publishDocs", "Gestaltung der Dokumente veröffentlichen", design, liveRev);
  const user = await requireBackoffice();
  const { base, live } = await loadStoredDocs();
  const rev = Number(liveRev) + 1;
  const ok = await writeStored(DOC_DESIGN_KEYS.live, { rev, by: user.name, at: new Date().toISOString(), design: cleanDocDesign(design, base) }, Number(liveRev));
  if (!ok) {
    const error = "Inzwischen wurde eine andere Gestaltung veröffentlicht. Bitte die Seite neu laden und prüfen.";
    if (inApproval()) throw new Error(error);
    return { ok: false, error };
  }
  const before = JSON.stringify(live ?? { rev: 0, by: "", at: "", design: base });
  await prisma.setting.upsert({ where: { key: DOC_DESIGN_KEYS.before }, update: { value: before }, create: { key: DOC_DESIGN_KEYS.before, value: before } });
  revalidatePath("/", "layout");
  return { ok: true, rev };
}
