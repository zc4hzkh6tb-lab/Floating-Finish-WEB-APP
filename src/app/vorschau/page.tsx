import { requireArea } from "@/lib/gate";
import { loadMasterData } from "@/lib/masterdata";
import { loadStored } from "@/lib/designDb";
import { Preview } from "./Preview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vorschau", robots: { index: false } };

/** Vorschau im Editor „Gestaltung“ (als eingebetteter Rahmen). Bekommt jede Änderung sofort, auch ungespeicherte. */
export default async function VorschauPage() {
  await requireArea("buchungstool");
  const [data, { base, draft, live }] = await Promise.all([loadMasterData(), loadStored()]);
  return <Preview data={data} initial={draft?.design ?? live?.design ?? base} />;
}
