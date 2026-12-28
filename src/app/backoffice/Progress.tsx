/** Kleine Fortschrittsanzeige eines Jobs: welche Schritte/Dokumente es schon gibt. */
export function Progress({ steps }: { steps: { label: string; done: boolean; partial?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {steps.map((s) => (
        <span
          key={s.label}
          title={`${s.label}: ${s.done ? "erledigt" : s.partial ? "teilweise" : "fehlt noch"}`}
          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${s.done ? "bg-emerald-600/30 text-emerald-200" : s.partial ? "bg-amber-600/30 text-amber-200" : "bg-neutral-800 text-neutral-500"}`}
        >
          {s.done ? "✓ " : ""}{s.label}
        </span>
      ))}
    </div>
  );
}

type JobLike = {
  offers: { status: string }[];
  documents: { type: string }[];
  staff: { userId: string; status: string }[];
  plans: unknown[];
  materials: { packed: boolean }[];
  checklists: { userId: string | null; items: { done: boolean }[] }[];
  positions?: { kind: string; packed: boolean }[];
};

export function jobSteps(b: JobLike) {
  const has = (t: string) => b.documents.some((d) => d.type === t);
  const accepted = b.staff.filter((s) => s.status === "ZUGESAGT").length;
  const asked = b.staff.filter((s) => s.status !== "ZURUECKGEZOGEN").length;
  const items = b.positions?.some((p) => p.kind === "ARTICLE") ? b.positions.filter((p) => p.kind === "ARTICLE") : b.materials;
  const packed = items.filter((m) => m.packed).length;
  const lists = b.checklists.filter((c) => !c.userId || b.staff.some((s) => s.userId === c.userId && (s.status === "ZUGESAGT" || s.status === "OFFEN"))).flatMap((c) => c.items);
  const ticked = lists.filter((i) => i.done).length;
  return [
    { label: "Angebot", done: b.offers.some((o) => o.status === "ANGENOMMEN"), partial: b.offers.length > 0 },
    { label: "AB", done: has("AUFTRAGSBESTAETIGUNG") },
    { label: "Personal", done: asked > 0 && accepted === asked, partial: asked > 0 },
    { label: "Plan", done: b.plans.length > 0 },
    { label: "Packliste", done: items.length > 0 && packed === items.length, partial: items.length > 0 },
    { label: lists.length ? `Checklisten ${ticked}/${lists.length}` : "Checklisten", done: lists.length > 0 && ticked === lists.length, partial: lists.length > 0 },
    { label: "Lieferschein", done: has("LIEFERSCHEIN") },
  ];
}
