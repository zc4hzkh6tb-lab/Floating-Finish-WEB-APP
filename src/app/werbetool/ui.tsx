const ERRORS: Record<string, string> = {
  angaben: "Nicht gespeichert: Bitte einen Namen angeben und mindestens eine Art der Werbung ankreuzen.",
  preis: "Nicht gespeichert: Der Preis muss eine Zahl sein, zum Beispiel 150 oder 149,50.",
  mail: "Nicht gespeichert: Bitte die Mailadresse prüfen.",
};
export type Search = Promise<{ ok?: string; fehler?: string; filter?: string }>;

export function ToolPage({ title, intro, back, params, children }: { title: string; intro?: string; back?: React.ReactNode; params?: { ok?: string; fehler?: string }; children: React.ReactNode }) {
  const error = params?.fehler && ERRORS[params.fehler];
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      {back && <div className="mb-2 text-sm">{back}</div>}
      <h1 className="text-2xl font-bold">{title}</h1>
      {intro && <p className="mt-1 max-w-3xl text-sm text-neutral-400">{intro}</p>}
      {params?.ok && <p role="status" className="mt-4 rounded-lg border border-emerald-700 bg-emerald-950/60 px-3 py-2 text-sm text-emerald-100">Gespeichert.</p>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-700 bg-red-950/60 px-3 py-2 text-sm text-red-100">{error}</p>}
      <div className="mt-5 space-y-4">{children}</div>
    </div>
  );
}
