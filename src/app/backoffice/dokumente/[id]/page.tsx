import { requireArea } from "@/lib/gate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { DOC_TYPES, PRICED_DOCS, eur } from "@/lib/labels";
import { getSettings } from "@/lib/settings";
import type { DocData } from "@/lib/documents";
import { PrintButton } from "../../PrintButton";
import { mailTo } from "@/lib/project";
import { DocSheet } from "@/components/docs/DocSheet";
import { DocLines, PackList, docNet } from "@/components/docs/content";
import { contentOptions, type DocKey, DOCS } from "@/lib/docDesign";
import { loadDocLook } from "@/lib/docDesignDb";
import { DocControls, projectShown } from "../../DocControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dokument" };

export default async function DocumentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopf?: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const [doc, s, look] = await Promise.all([prisma.document.findUnique({ where: { id }, include: { booking: true } }), getSettings(), loadDocLook()]);
  if (!doc) notFound();
  const data = doc.data as unknown as DocData | null;
  const back = <PrintButton back={`/backoffice/anfragen/${doc.bookingId}?tab=plaene`} backLabel={`Job #${doc.booking.number}`} />;
  if (!data) {
    return (
      <div className="mx-auto max-w-3xl bg-white px-10 py-10 text-black">
        {back}
        <h1 className="mt-6 text-xl font-bold">{doc.title}</h1>
        <p className="mt-2 text-sm">Dieses Dokument wurde vor der Dokumentenfunktion angelegt und hat keinen gespeicherten Inhalt.{doc.note && <><br />Notiz: {doc.note}</>}</p>
      </div>
    );
  }
  const type = doc.type;
  const label = DOC_TYPES[type] ?? type;
  const key = (type.toLowerCase() in DOCS ? type.toLowerCase() : "anfrage") as DocKey;
  const priced = PRICED_DOCS.has(type);
  const vatRate = Number(s.mwst) || 19;
  const recipient = type === "ZUMIETANFRAGE" && data.supplier ? [data.supplier.name, data.supplier.contactName, ...data.supplier.address].filter(Boolean) : data.job.address;
  const shown = projectShown(look, key, (await searchParams).kopf);
  const due = new Date(doc.createdAt.getTime() + (parseInt(s.rechnung_zahlungsziel, 10) || 14) * 864e5);
  const prefix = type === "RECHNUNG" ? "R" : "D";
  const dm = await mailTo(doc.bookingId, type === "RECHNUNG");
  const to = type === "ZUMIETANFRAGE" ? data.supplier?.email ?? "" : dm.to;
  const mail = { bookingId: doc.bookingId, to, subject: `${label} ${prefix}-${doc.number}: ${data.job.eventName}`, filename: `${label} ${prefix}-${doc.number}.pdf`.replace(/\//g, "-"), body: `${type === "ZUMIETANFRAGE" ? "Hallo," : dm.greeting}\n\nanbei erhalten Sie ${label} ${prefix}-${doc.number} zu ${data.job.eventName}.` };
  const date = doc.createdAt.toLocaleDateString("de-DE");
  const number = `${prefix}-${doc.number}`;
  const o = contentOptions(look, key);
  return (
    <DocSheet
      doc={key}
      look={look}
      title={label}
      meta={[`${type === "RECHNUNG" ? "Rechnung" : "Dokument"} ${number} · Projekt #${data.job.number}`, `Datum ${date}`, type === "RECHNUNG" ? `zahlbar bis ${due.toLocaleDateString("de-DE")}` : ""]}
      vars={{ nummer: number, datum: date, notiz: doc.note, lieferant: data.supplier?.contactName, faellig: due.toLocaleDateString("de-DE"), summe: priced ? eur(docNet(data.lines) * (1 + vatRate / 100)) : "" }}
      recipient={recipient.filter((x): x is string => !!x)}
      project={{ number: data.job.number, eventName: data.job.eventName, organizer: data.job.organizer, location: data.job.location, days: data.job.days, contact: [data.job.contactName, data.job.contactPhone, data.job.contactEmail].filter(Boolean).join(" · "), owner: data.job.owner ?? null, updatedAt: data.job.updatedAt ?? null }}
      showProject={shown}
      controls={<DocControls back={`/backoffice/anfragen/${doc.bookingId}?tab=positionen`} backLabel={`Projekt #${doc.booking.number}`} href={`/backoffice/dokumente/${doc.id}`} shown={shown} mail={mail} />}
    >
      {type === "PACKLISTE" ? <PackList lines={data.lines} o={o} /> : <DocLines lines={data.lines} priced={priced} physical={!priced && type !== "ANFRAGE"} vatRate={vatRate} o={o} />}
    </DocSheet>
  );
}
