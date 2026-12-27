// Kontrolle im Job: Erfüllt der Auftrag die Vorgaben aller Serien, die dort fahren? Feste Regeln, keine KI.

export type SeriesRules = { code: string; name: string; minCameras: number | null; minSpeakers: number | null; checkItems: string[] };
export type CheckItem = {
  /** Schlüssel in BookingRequest.seriesDone. Er enthält die Vorgabe selbst: Ändert sie sich, muss neu geprüft werden. */
  key: string;
  series: string;
  kind: "ZAHL" | "PUNKT";
  text: string;
  /** Vorgabe von allein erfüllt (nur bei Zahlen) */
  met: boolean;
  /** abgehakt, bei Zahlen: Ausnahme genehmigt */
  done: boolean;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * days: Serien je Tag, cameras: geplante Kameras je Tag in derselben Reihenfolge.
 * Kameras zählen an jedem Tag, an dem die Serie fährt. dayName liefert den Namen eines Tages für die Meldung.
 */
export function checkSeries(input: { series: SeriesRules[]; days: string[][]; cameras: number[]; speakers: number | null; done: string[]; dayName: (i: number) => string }): CheckItem[] {
  const done = new Set(input.done);
  return input.series.flatMap((s) => {
    const on = input.days.flatMap((codes, i) => (codes.includes(s.code) ? [i] : []));
    if (input.days.length && !on.length) return [];
    const items: CheckItem[] = [];
    const add = (kind: CheckItem["kind"], rule: string, text: string, met: boolean) => {
      const key = `${s.code}:${rule}`;
      items.push({ key, series: s.name, kind, text, met, done: done.has(key) });
    };
    const need = s.minCameras ?? 0;
    if (need > 0) {
      const short = on.filter((i) => input.cameras[i] < need);
      const least = Math.min(...(short.length ? short : on).map((i) => input.cameras[i]), Infinity);
      const have = Number.isFinite(least) ? least : 0;
      add("ZAHL", `kameras>=${need}`, have >= need ? `Mindestens ${plural(need, "Kamera", "Kameras")}, geplant: ${have}` : `Es ${need - have === 1 ? "fehlt" : "fehlen"} ${plural(need - have, "Kamera", "Kameras")}${short.length ? ` am ${short.map(input.dayName).join(" und ")}` : ""}: ${need} vorgeschrieben, ${have} geplant`, have >= need);
    }
    const talk = s.minSpeakers ?? 0;
    if (talk > 0) {
      const have = input.speakers ?? 0;
      add("ZAHL", `sprecher>=${talk}`, have >= talk ? `Mindestens ${talk} Sprecher, geplant: ${have}` : `Es ${talk - have === 1 ? "fehlt" : "fehlen"} ${talk - have} Sprecher: ${talk} vorgeschrieben, ${have} geplant`, have >= talk);
    }
    for (const t of s.checkItems) add("PUNKT", t, t, false);
    return items;
  });
}

/**
 * Geplante Kameras je Tag: fest im Paket plus Kamera-Add-ons dieses Tages.
 * Ohne Paket zählen die eingetragenen Perspektiven, falls es mehr sind als Kamera-Add-ons.
 */
export function plannedCameras(input: { days: string[]; hasPackage: boolean; included: number; perspectives: number | null; extras: { dayIds: string[] }[] }): number[] {
  return input.days.map((id) => {
    const extra = input.extras.filter((e) => e.dayIds.includes(id)).length;
    return input.hasPackage ? input.included + extra : Math.max(input.perspectives ?? 0, extra);
  });
}

export const openItems = (items: CheckItem[]) => items.filter((i) => !i.met && !i.done);
