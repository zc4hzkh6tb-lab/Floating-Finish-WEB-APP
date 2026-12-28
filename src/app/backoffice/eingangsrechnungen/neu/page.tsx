import { requireArea } from "@/lib/gate";
import { Back, Page } from "../../ui";
import { PurchaseForm } from "../Form";
import { formOptions } from "../formData";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ausgabe eintragen" };

export default async function NewPurchasePage() {
  await requireArea("einkauf", "REQUEST");
  return (
    <Page title="Ausgabe eintragen" back={<Back href="/backoffice/eingangsrechnungen" label="Eingangsrechnungen" />} intro="Für Ausgaben ohne Datei, zum Beispiel Löhne oder ältere Käufe. Hast du die Rechnung als PDF oder Foto, lade sie lieber hoch.">
      <PurchaseForm head={{ id: "", status: "PRUEFEN", supplierName: "", invoiceNo: "", date: new Date().toISOString().slice(0, 10), dueDate: "", vat: null, note: "" }} lines={[]} readOnly={false} {...await formOptions()} />
    </Page>
  );
}
