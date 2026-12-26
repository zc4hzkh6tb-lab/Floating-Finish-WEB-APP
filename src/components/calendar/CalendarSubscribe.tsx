import CopyButton from "@/app/app/kalender/CopyButton";

/** Abo-Links: drei Umfänge, dazu jede Gruppe einzeln (so bekommt sie im Handy-Kalender eine eigene Farbe). */
export function CalendarSubscribe({ host, token, groups }: { host: string; token: string; groups: { id: string; name: string; color: string }[] }) {
  const feed = `https://${host}/api/ical/${token}`;
  const row = (url: string, title: string, text?: string, color?: string) => (
    <div key={url} className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 py-2 first:border-t-0">
      <div className="min-w-0 text-sm">
        <div className="font-semibold">{color && <span className="mr-1.5 inline-block size-2.5 rounded-full" style={{ background: color }} />}{title}</div>
        {text && <div className="text-xs text-neutral-400">{text}</div>}
      </div>
      <div className="flex gap-2">
        <a href={url.replace("https://", "webcal://")} className="btn-primary !px-3 !py-2 text-sm">Abonnieren</a>
        <CopyButton text={url} />
      </div>
    </div>
  );
  return (
    <details className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
      <summary className="cursor-pointer font-semibold">Kalender-Abo für Apple, Google und Outlook</summary>
      <p className="mt-2 text-sm text-neutral-300">Neue und geänderte Termine erscheinen automatisch. Wie schnell, bestimmt dein Kalenderprogramm.</p>
      <div className="mt-2">
        {row(feed, "Nur meine Jobs", "zugesagte Einsätze mit Zeiten")}
        {row(`${feed}?umfang=meine`, "Meine Termine", "dazu angefragte Einsätze, private Termine, gemeinsame Termine und gesperrte Tage")}
        {row(`${feed}?umfang=alle`, "Alle Termine", "dazu fremde Veranstaltungen und Serientermine, eigene Einsätze mit ★")}
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm text-neutral-300">Gruppen einzeln abonnieren, jede mit eigener Farbe</summary>
        <div className="mt-2">{groups.map((g) => row(`${feed}?gruppe=${g.id}`, g.name, undefined, g.color))}</div>
      </details>
      <p className="mt-2 text-xs text-neutral-500">Google Kalender: „Weitere Kalender → Per URL“ und den kopierten Link einfügen. Die Links gelten nur für dich, bitte nicht weitergeben.</p>
    </details>
  );
}
