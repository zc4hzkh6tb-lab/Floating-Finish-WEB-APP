import Link from "next/link";
import type { ReactNode } from "react";
import type { SettingKey } from "@/lib/settings";
import { PrintButton } from "./PrintButton";
import { loadFolderLook } from "@/lib/folderDb";
import { MailDoc, type MailDefaults } from "@/components/MailDoc";

export type ProjectInfo = {
  number: number;
  eventName: string;
  organizer: string;
  location: string;
  days: string[];
  contact: string;
  owner: string | null;
  updatedAt: string | null; // ISO
};

/**
 * Einheitlicher Briefkopf für alle Standarddokumente (Anfrage, Angebot, AB, Lieferschein, Packliste, Rechnung):
 * Absender, Empfänger, Titel mit Nummer/Datum und – einblendbar – ein Projektkopf mit den Projektdaten.
 */
export function DocShell({ s, children }: { s: Record<SettingKey, string>; children: ReactNode }) {
  return (
    <div data-doc-sheet className="relative mx-auto min-h-screen max-w-3xl bg-white px-10 py-10 text-[13px] text-black print:max-w-none print:p-0">
      {s.briefpapier_url && (
        // Briefpapier als Hintergrund (beim Drucken „Hintergrundgrafiken“ aktivieren)
        // eslint-disable-next-line @next/next/no-img-element
        <img src={s.briefpapier_url} alt="" className="pointer-events-none absolute inset-0 -z-0 h-full w-full object-cover opacity-100 print:fixed" />
      )}
      <div className="relative">{children}</div>
      <p className="relative mt-12 border-t border-neutral-300 pt-2 text-center text-[10px] text-neutral-500">{s.firma_name} · {s.firma_kontakt} · {s.firma_bank}</p>
    </div>
  );
}

/** Logo aus der Gestaltung, sonst der Firmenname. */
async function DocLogo({ name }: { name: string }) {
  const { documentLogo } = await loadFolderLook();
  // eslint-disable-next-line @next/next/no-img-element
  return documentLogo ? <img src={documentLogo} alt={name} className="mb-1 ml-auto h-12 max-w-56 object-contain object-right" /> : <div className="text-xl font-bold">{name}</div>;
}

export function DocHeader({
  s,
  recipient,
  title,
  meta,
  project,
  showProject,
  back,
  backLabel,
  toggleHref,
  mail,
}: {
  s: Record<SettingKey, string>;
  recipient: string[];
  title: string;
  meta: ReactNode;
  project: ProjectInfo;
  showProject: boolean;
  back?: string;
  backLabel?: string;
  toggleHref?: string;
  mail?: MailDefaults;
}) {
  const p = project;
  const cell = (k: string, v: ReactNode) => (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-neutral-500">{k}</div>
      <div className="font-medium">{v || "–"}</div>
    </div>
  );
  return (
    <>
      <div className="flex justify-between gap-4">
        <div className="text-xs text-neutral-600">{s.firma_name} · {s.firma_adresse.replace(/\n/g, " · ")}</div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <PrintButton back={back} backLabel={backLabel} />
          {mail && <MailDoc d={mail} />}
          {toggleHref && <Link href={toggleHref} className="rounded border border-neutral-400 px-3 py-1.5 text-sm">{showProject ? "Projektkopf ausblenden" : "Projektkopf einblenden"}</Link>}
        </div>
      </div>
      <div className="mt-8 flex justify-between">
        <div className="whitespace-pre-line">{recipient.filter(Boolean).join("\n")}</div>
        <div className="text-right">
          <DocLogo name={s.firma_name} />
          <div className="whitespace-pre-line text-xs">{s.firma_adresse}</div>
          <div className="text-xs">{s.firma_kontakt}</div>
        </div>
      </div>
      <div className="mt-10 flex items-end justify-between">
        <h1 className="text-xl font-bold">{title}</h1>
        <div className="text-right text-xs">{meta}</div>
      </div>
      {showProject ? (
        <div className="mt-3 grid grid-cols-3 gap-x-4 gap-y-2 rounded border border-neutral-400 p-3 text-xs">
          {cell("Projekt", `#${p.number} · ${p.eventName}`)}
          {cell("Veranstalter", p.organizer)}
          {cell("Ort", p.location)}
          {cell("Termin", p.days.length ? <>{p.days.map((d) => <div key={d}>{d}</div>)}</> : "")}
          {cell("Ansprechpartner", p.contact)}
          {cell("Bearbeiter", p.owner)}
          {cell("Bearbeitet am", p.updatedAt ? new Date(p.updatedAt).toLocaleDateString("de-DE") : "")}
        </div>
      ) : (
        <p className="mt-1 text-xs text-neutral-600">{p.eventName} · {p.location} · {p.days.join(", ")}</p>
      )}
    </>
  );
}
