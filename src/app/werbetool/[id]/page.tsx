import { notFound } from "next/navigation";
import { deleteInquiry, saveInquiry } from "@/app/backoffice/ad-actions";
import { Back, Card, DeleteButton, Fold, L, SaveButton } from "@/app/backoffice/ui";
import { AD_MATERIAL, AD_STATUS, AD_WHEN, adDates, adPriceLine, pickDetails, tooLong, type AdEvent, type AdPick } from "@/lib/ads";
import { prisma } from "@/lib/db";
import { safeUrl } from "@/lib/design";
import { requireArea } from "@/lib/gate";
import { ToolPage } from "../ui";

const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

/** Adresse aus dem öffentlichen Formular: nur http(s) wird anklickbar. */
function Ext({ value }: { value: string }) {
  const url = safeUrl(/^https?:\/\//i.test(value) ? value : /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(value) ? `https://${value}` : "");
  return url ? <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-amber-400 hover:underline">{value}</a> : <>{value}</>;
}

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return <dl className="space-y-3 text-sm">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-xs text-neutral-400">{k}</dt><dd className="break-words whitespace-pre-line">{v}</dd></div>)}</dl>;
}

export default async function InquiryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireArea("werbung");
  const i = await prisma.adInquiry.findUnique({ where: { id: (await params).id } });
  if (!i) notFound();
  const events = i.events as AdEvent[];
  return (
    <ToolPage title={i.company} intro={`Werbeanfrage W-${i.number}, eingegangen am ${i.createdAt.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" })} Uhr`} back={<Back href="/werbetool" label="Alle Anfragen" />}>
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <Card title="Gewünschte Werbeflächen">
            <ul className="divide-y divide-neutral-800 text-sm">
              {(i.slots as AdPick[]).map((p) => (
                <li key={p.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
                  <div className="min-w-0"><div className="font-medium">{p.name}</div><div className="text-neutral-400">{pickDetails(p)}</div>{p.note && <div className="mt-1 break-words">Wunsch: {p.note}</div>}{tooLong(p) && <div className="mt-1 text-amber-300">Länger als erlaubt (höchstens {p.maxSeconds} Sekunden)</div>}</div>
                  <div className="text-neutral-400">{adPriceLine(p)}</div>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Was und wann">
            <Rows rows={[
              ["Inhalt", i.content],
              ["Material", AD_MATERIAL[i.material]],
              ["Link zum Material", i.materialUrl && <Ext value={i.materialUrl} />],
              ["Wann", events.length ? events.map((e) => `${adDates(e.date, e.endDate)}: ${e.name}, ${e.place} (${e.series})`).join("\n") : [AD_WHEN[i.whenMode], adDates(iso(i.dateFrom), iso(i.dateTo))].filter(Boolean).join(": ")],
              ["Budget", i.budget],
              ["Nachricht", i.message],
            ]} />
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Bearbeiten">
            <form action={saveInquiry} className="space-y-3">
              <input type="hidden" name="id" value={i.id} />
              <L label="Status"><select name="status" defaultValue={i.status} key={i.status} className="input">{Object.entries(AD_STATUS).map(([k, x]) => <option key={k} value={k}>{x.label}</option>)}</select></L>
              <L label="Interne Notiz"><textarea name="notes" rows={5} maxLength={10000} defaultValue={i.notes ?? ""} className="input" /></L>
              <SaveButton />
            </form>
          </Card>
          <Card title="Kontakt">
            <Rows rows={[
              ["Ansprechpartner", i.contactName],
              ["E-Mail", <a key="m" href={`mailto:${encodeURIComponent(i.email)}?subject=${encodeURIComponent(`Deine Werbeanfrage W-${i.number}`)}`} className="break-all text-amber-400 hover:underline">{i.email}</a>],
              ["Telefon", i.phone && <a href={`tel:${i.phone.replace(/[^\d+]/g, "")}`} className="text-amber-400 hover:underline">{i.phone}</a>],
              ["Website", i.website && <Ext value={i.website} />],
            ]} />
          </Card>
          <Fold title="Anfrage löschen"><p className="mb-3 text-sm text-neutral-400">Löscht die Anfrage mit allen Kontaktdaten. Das lässt sich nicht rückgängig machen.</p><DeleteButton action={deleteInquiry} id={i.id} label="Endgültig löschen" /></Fold>
        </div>
      </div>
    </ToolPage>
  );
}
