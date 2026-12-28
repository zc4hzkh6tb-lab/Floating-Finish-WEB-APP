"use client";

import { useEffect, useState } from "react";
import { DocLines, InvoiceTable, MaterialBody, OfferTable, PackList, ProtocolBody, ReportBody, RundownBody, SectionBody } from "@/components/docs/content";
import { DocSheet, type Vars } from "@/components/docs/DocSheet";
import { FolderSheet, folderVars } from "@/components/FolderSheet";
import { PdfButton } from "@/components/MailDoc";
import { DOCS, contentOptions, fillDoc, type DocKey, type DocLook } from "@/lib/docDesign";
import type { Folder } from "@/lib/folder";
import { eur } from "@/lib/labels";
import { CHECKS, DATE, FOLDER, INVOICE, LINES, NET, OFFER_ITEMS, PHYSICAL, PROJECT, RECIPIENT, REPORT, RUNDOWN, SECTIONS } from "./samples";

function Sample({ doc, look }: { doc: DocKey; look: DocLook }) {
  const pdf = <><PdfButton filename={`Vorschau ${DOCS[doc].label}.pdf`} label="Vorschau als PDF öffnen ↗" /><span className="text-xs text-neutral-500">Beispieldaten</span></>;
  if (doc === "mappe") {
    const m = look.d.mappe;
    const f = { ...FOLDER, title: m.title, company: look.company, blocks: look.d.docs.mappe.blocks, options: contentOptions(look, "angebot"), confirmTitle: m.confirmTitle, confirmText: "", parts: [] } as Folder;
    const vars = { ...folderVars(f), angebot: `A-${f.offer.number}`, einleitung: f.offer.intro, schluss: f.offer.outro };
    f.parts = m.parts.filter((p) => p.on || p.key === "angebot").map((p) => ({ key: p.key, title: p.title, before: fillDoc(p.before, vars), after: fillDoc(p.after, vars) }));
    f.confirmText = fillDoc(m.confirmText, vars);
    f.summary = fillDoc(m.summary, { ...vars, paket: "das Paket Mittel", paketbeschreibung: "Drei Kameras und Grafiken.", addons: "Dazu kommen: LED-Wand." });
    const confirm = (
      <div className="rounded-lg border-2 p-5" style={{ borderColor: "var(--ff-accent)" }}>
        <h2 className="text-xl font-bold">{f.confirmTitle}</h2>
        <p className="mt-2 whitespace-pre-line">{f.confirmText}</p>
        <p className="mt-4 rounded-lg px-5 py-4 text-center text-base font-bold" style={{ background: "var(--ff-accent)", color: "var(--ff-on-accent)" }}>Jetzt Angebot verbindlich bestätigen</p>
      </div>
    );
    return <FolderSheet f={f} look={look} portal="#" confirm={confirm} controls={pdf} />;
  }
  const o = contentOptions(look, doc);
  const base: Vars = { datum: DATE, notiz: "Beispiel für eine Notiz zum Dokument.", faellig: "29.03.2027", summe: eur(NET * 1.19), einleitung: FOLDER.offer.intro, schluss: FOLDER.offer.outro, gueltig: FOLDER.offer.validUntil, prozent: 30, rechnung: "R-2041", lieferant: "Robin Beispiel" };
  const invoice = (type: string, net: number) => <InvoiceTable inv={{ type, percent: 30, net, vatRate: 19, note: null }} d={INVOICE} />;
  const map: Record<Exclude<DocKey, "mappe">, { nummer: string; title: string; meta?: string[]; body: React.ReactNode }> = {
    angebot: { nummer: "A-1042", title: "Livestream", meta: ["Angebot A-1042 · Projekt #123", `Datum ${DATE}`, `gültig bis ${FOLDER.offer.validUntil}`], body: <OfferTable items={OFFER_ITEMS} vatRate={19} o={o} /> },
    anfrage: { nummer: "D-501", title: "Anfrage", body: <DocLines lines={LINES.filter((l) => l.kind !== "SUBTOTAL")} priced={false} physical={false} vatRate={19} o={o} /> },
    auftragsbestaetigung: { nummer: "D-502", title: "Auftragsbestätigung", body: <DocLines lines={LINES} priced physical={false} vatRate={19} o={o} /> },
    rechnung: { nummer: "R-2041", title: "Rechnung", meta: ["Rechnung R-2041 · Projekt #123", `Datum ${DATE}`, "zahlbar bis 29.03.2027"], body: invoice("RECHNUNG", NET) },
    anzahlung: { nummer: "R-2040", title: "Anzahlungsrechnung", meta: ["Rechnung R-2040 · Projekt #123", `Datum ${DATE}`, "zahlbar bis 29.03.2027"], body: invoice("ANZAHLUNG", NET * 0.3) },
    gutschrift: { nummer: "R-2042", title: "Gutschrift", meta: ["Gutschrift R-2042 · Projekt #123", `Datum ${DATE}`], body: invoice("GUTSCHRIFT", 250) },
    lieferschein: { nummer: "D-503", title: "Lieferschein", body: <DocLines lines={PHYSICAL} priced={false} physical vatRate={19} o={o} /> },
    bericht: { nummer: "#123", title: `Bericht: ${PROJECT.eventName}`, meta: ["Projekt #123", `Stand ${DATE}`], body: <ReportBody r={REPORT} /> },
    protokoll: { nummer: "#123", title: "Technik-Protokoll", meta: ["Projekt #123", `Stand ${DATE}`], body: <ProtocolBody checks={CHECKS} /> },
    zumietanfrage: { nummer: "D-504", title: "Zumietanfrage", body: <DocLines lines={PHYSICAL.slice(0, 2)} priced={false} physical vatRate={19} o={{ ...o, weight: false }} /> },
    packliste: { nummer: "D-505", title: "Packliste", body: <PackList lines={PHYSICAL} o={o} /> },
    materialliste: { nummer: "#123", title: "Packliste #123", meta: [`Stand ${DATE}`], body: <MaterialBody groups={[["Kameratechnik", PHYSICAL.map((l, i) => ({ id: String(i), quantity: l.quantity, name: l.name, number: l.number, storage: l.storage }))]]} /> },
    ablauf: { nummer: "#123", title: `Sendeablauf · ${PROJECT.eventName}`, meta: ["Projekt #123", `Stand ${DATE}`], body: <RundownBody rows={RUNDOWN} /> },
    planliste: { nummer: "#123", title: "Packliste je Abschnitt · Aufbauplan", meta: ["Projekt #123", `Stand ${DATE}`], body: <SectionBody sections={SECTIONS} /> },
  };
  const x = map[doc];
  return (
    <DocSheet doc={doc} look={look} title={x.title} meta={x.meta ?? [`Dokument ${x.nummer} · Projekt #123`, `Datum ${DATE}`]} vars={{ ...base, nummer: x.nummer }} recipient={RECIPIENT} project={PROJECT} controls={pdf}>
      {x.body}
    </DocSheet>
  );
}

export function DocPreview({ look }: { look: DocLook }) {
  const [d, setD] = useState(look.d);
  const [doc, setDoc] = useState<DocKey>("mappe");

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      if (e.data?.type === "ff-design") {
        setD(e.data.design);
        setDoc(e.data.page);
      } else if (e.data?.type === "ff-show") {
        document.querySelector(`[data-block="${CSS.escape(String(e.data.id))}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "ff-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [doc]);

  const onClick = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest("a")) e.preventDefault();
    const id = el.closest<HTMLElement>("[data-block]")?.dataset.block;
    if (id) window.parent.postMessage({ type: "ff-select", id }, window.location.origin);
  };
  return <div onClickCapture={onClick} className="min-h-screen bg-neutral-600 py-6"><Sample doc={doc} look={{ ...look, d }} /></div>;
}
