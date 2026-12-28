import { redirect } from "next/navigation";

/** Alte Adresse, z. B. aus dem Schnellzugriff. */
export default function OldFolderSettings() {
  redirect("/backoffice/einstellungen/dokumente");
}
