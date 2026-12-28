import Link from "next/link";
import { MailDoc, PdfButton, type MailDefaults } from "@/components/MailDoc";
import type { DocKey, DocLook } from "@/lib/docDesign";
import { PrintButton } from "./PrintButton";

/** Projektkopf in dieser Ansicht: ?kopf=1 oder ?kopf=0, sonst wie in der Gestaltung der Dokumente. */
export function projectShown(look: DocLook, doc: DocKey, kopf?: string) {
  if (kopf === "0" || kopf === "1") return kopf === "1";
  return !look.d.docs[doc].blocks.find((b) => b.type === "projekt")?.hidden;
}

/** Leiste über einem Dokument: zurück, drucken, PDF, Mail und Projektkopf umschalten. */
export function DocControls({ back, backLabel, mail, filename, href, shown }: { back: string; backLabel: string; mail?: MailDefaults; filename?: string; href?: string; shown?: boolean }) {
  return (
    <>
      <PrintButton back={back} backLabel={backLabel} />
      {mail ? <MailDoc d={mail} /> : filename && <PdfButton filename={filename} />}
      {href && <Link href={`${href}?kopf=${shown ? 0 : 1}`} className="rounded border border-neutral-400 px-3 py-1.5 text-sm">{shown ? "Projektkopf ausblenden" : "Projektkopf einblenden"}</Link>}
    </>
  );
}
