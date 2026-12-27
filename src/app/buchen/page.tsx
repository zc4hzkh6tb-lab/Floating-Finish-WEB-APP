import { Blocks } from "@/components/site/Blocks";
import { loadDesign } from "@/lib/designDb";
import { loadMasterData } from "@/lib/masterdata";
import BookingWizard from "./BookingWizard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stream buchen" };

export default async function BuchenPage() {
  const [data, d] = await Promise.all([loadMasterData(), loadDesign()]);
  return <BookingWizard data={data} intro={<Blocks blocks={d.pages.buchung} d={d} />} packageImages={d.packageImages} addonImages={d.addonImages} />;
}
