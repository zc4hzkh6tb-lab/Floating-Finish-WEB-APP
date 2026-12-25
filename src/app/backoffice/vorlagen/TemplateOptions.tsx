import type { TemplateChoice } from "@/lib/eventTemplates";

/** Vorlagen für ein <select>, gruppiert nach Anlage. Passende Anlage steht oben. */
export function TemplateOptions({ templates, rigId }: { templates: TemplateChoice[]; rigId?: string | null }) {
  const groups = new Map<string, TemplateChoice[]>();
  for (const t of templates) groups.set(t.rigId ?? "", [...(groups.get(t.rigId ?? "") ?? []), t]);
  const sorted = [...groups].sort(([a], [b]) => Number(!!rigId && b === rigId) - Number(!!rigId && a === rigId));
  return sorted.map(([id, list]) => (
    <optgroup key={id} label={(list[0].rig?.name ?? "Ohne feste Anlage") + (rigId && id === rigId ? " (passt zum Paket)" : "")}>
      {list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
    </optgroup>
  ));
}
