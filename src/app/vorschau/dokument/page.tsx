import { loadDocLook, loadStoredDocs } from "@/lib/docDesignDb";
import { requireArea } from "@/lib/gate";
import { DocPreview } from "./DocPreview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vorschau", robots: { index: false } };

/** Vorschau im Editor „Dokumente gestalten“ mit Beispieldaten. Bekommt jede Änderung sofort, auch ungespeicherte. */
export default async function DocPreviewPage() {
  await requireArea("einstellungen");
  const [look, { base, draft, live }] = await Promise.all([loadDocLook(), loadStoredDocs()]);
  return <DocPreview look={{ ...look, d: draft?.design ?? live?.design ?? base }} />;
}
