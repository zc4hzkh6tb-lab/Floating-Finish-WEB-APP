import CopyButton from "@/components/CopyButton";
import { siteOrigin } from "@/lib/project";
import { shareOffer } from "../job-actions";

/** Ein Weg zum Kunden: Mail mit Mappe und Bestätigungsknopf, oder Link kopieren und selbst verschicken. */
export async function SendOffer({ o }: { o: { id: string; publicToken: string | null; status: string; viewedAt: Date | null } }) {
  if (!o.publicToken)
    return (
      <form action={shareOffer} className="flex flex-wrap items-center gap-2 text-sm">
        <input type="hidden" name="offerId" value={o.id} />
        <button name="next" value="mail" className="btn-primary !py-2">✉ An den Kunden schicken</button>
        <button className="btn-ghost">Nur Link erzeugen</button>
        <span className="w-full text-neutral-400">Das Angebot gilt dann als versendet. Die Mail kannst du vor dem Absenden noch ansehen und ändern.</span>
      </form>
    );
  const url = `${await siteOrigin()}/angebot/${o.publicToken}`;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <a href={`/backoffice/angebote/${o.id}/mappe/druck${o.status === "VERSENDET" ? "?mail=1" : ""}`} className={o.status === "VERSENDET" ? "btn-primary !py-2" : "btn-ghost"}>{o.status === "VERSENDET" ? "✉ Mail an den Kunden" : "Mappe, PDF und Mail"}</a>
      <CopyButton text={url} />
      <a href={url} target="_blank" className="btn-ghost">Ansehen wie der Kunde</a>
      <span className="text-neutral-400">{o.viewedAt ? `Kunden-Link zuerst geöffnet am ${o.viewedAt.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}` : "Kunden-Link noch nicht geöffnet"}</span>
    </div>
  );
}
