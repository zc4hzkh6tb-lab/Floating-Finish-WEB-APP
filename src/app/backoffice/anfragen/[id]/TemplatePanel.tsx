import Link from "next/link";
import { prisma } from "@/lib/db";
import { eventTemplateChoices } from "@/lib/eventTemplates";
import { applyTemplateToJob } from "../../vorlagen/actions";
import { TemplateOptions } from "../../vorlagen/TemplateOptions";
import type { Job } from "./data";
import { Hidden } from "./ui";

/** Event-Vorlage passend zur Anlage auswählen und in den Job übernehmen. */
export async function TemplatePanel({ b }: { b: Job }) {
  const [templates, pkg] = await Promise.all([
    eventTemplateChoices(),
    b.packageId ? prisma.package.findUnique({ where: { id: b.packageId }, select: { rigId: true } }) : null,
  ]);
  return (
    <section className="rounded-xl border border-neutral-800 p-4 text-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Event-Vorlage</h2>
        {b.eventTemplate && <span className="text-xs text-emerald-400">✓ zuletzt übernommen: {b.eventTemplate.name}</span>}
      </div>
      {templates.length === 0 ? (
        <p className="text-neutral-400">Noch keine Vorlage angelegt. Vorlagen erstellst du unter <Link href="/backoffice/vorlagen" className="text-amber-400 hover:underline">Vorlagen → Event-Vorlagen</Link>.</p>
      ) : (
        <form action={applyTemplateToJob} className="flex flex-wrap items-center gap-3">
          <Hidden id={b.id} />
          <select name="eventTemplateId" defaultValue="" required aria-label="Event-Vorlage" className="input !w-auto min-w-64 !py-1.5"><option value="">Vorlage wählen …</option><TemplateOptions templates={templates} rigId={pkg?.rigId} /></select>
          <label className="flex items-center gap-1.5 text-neutral-300"><input type="checkbox" name="replaceSetup" className="size-4 accent-amber-500" />vorhandenes Paket und Grundsetup ersetzen</label>
          <button className="btn-ghost !py-1.5">Vorlage übernehmen</button>
          <p className="basis-full text-xs text-neutral-500">Ergänzt Add-ons, Zeiten, Checklisten und Pläne. Vorhandenes bleibt stehen. Material kommt nur dazu, wenn die Positionen noch leer sind.</p>
        </form>
      )}
    </section>
  );
}
