"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { TableTools } from "./TableTools";
import { areaForPath, AREA_LABEL, type Perms } from "@/lib/perms";

const HINTS: Record<string, [string, string]> = {
  eingereicht: ["border-sky-600 bg-sky-950/60 text-sky-100", "Deine Änderung wurde zur Genehmigung eingereicht. Ein Admin gibt sie frei."],
  keinrecht: ["border-red-700 bg-red-950/60 text-red-100", "Dafür fehlt dir die Berechtigung. Die Änderung wurde nicht gespeichert."],
  keinedatei: ["border-red-700 bg-red-950/60 text-red-100", "Dateien (z. B. Bilder) können nicht zur Genehmigung eingereicht werden. Bitte einen Admin hochladen lassen."],
};

/** Zeigt je Bereich, ob man nur sehen oder nur mit Genehmigung ändern darf, und sperrt Eingaben bei „nur sehen“. */
function Hint() {
  const hint = HINTS[useSearchParams().get("hinweis") ?? ""];
  if (!hint) return null;
  return <div className="px-4 pt-4 print:hidden"><p className={`rounded-lg border px-3 py-2 text-sm ${hint[0]}`}>{hint[1]}</p></div>;
}

export function AccessFrame({ perms, children }: { perms: Perms; children: React.ReactNode }) {
  const path = usePathname();
  const area = areaForPath(path);
  const level = area && area !== "system" ? perms[area] : "EDIT";
  return (
    <div className={level === "VIEW" ? "ff-readonly" : ""}>
      <Suspense fallback={null}><Hint /></Suspense>
      {(level === "VIEW" || level === "REQUEST") && (
        <div className="space-y-2 px-4 pt-4 print:hidden">
          {level === "VIEW" && area && area !== "system" && (
            <p className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-300">👁 {AREA_LABEL[area]}: nur Ansicht. Ändern darfst du hier nichts.</p>
          )}
          {level === "REQUEST" && area && area !== "system" && (
            <p className="rounded-lg border border-amber-700 bg-amber-950/40 px-3 py-2 text-sm text-amber-100">✋ {AREA_LABEL[area]}: Deine Änderungen gehen erst zur Genehmigung an einen Admin.</p>
          )}
        </div>
      )}
      <TableTools>{children}</TableTools>
    </div>
  );
}
