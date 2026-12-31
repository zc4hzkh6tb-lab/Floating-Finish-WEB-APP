import Link from "next/link";
import { requireBackoffice } from "@/lib/auth";
import { permsOf } from "@/lib/gate";
import { AREAS, AREA_LABEL, type Area } from "@/lib/perms";

export const metadata = { title: "Kein Zugriff" };

const START: Record<Area, string> = {
  jobs: "/backoffice",
  angebote: "/backoffice/angebote",
  einkauf: "/backoffice/eingangsrechnungen",
  plaene: "/backoffice/plaene",
  material: "/backoffice/inventar",
  kontakte: "/backoffice/veranstalter",
  personal: "/backoffice/personal",
  buchungstool: "/backoffice/stammdaten/pakete",
  werbung: "/werbetool",
  auswertungen: "/backoffice/auswertungen",
  einstellungen: "/backoffice/einstellungen",
};

export default async function NoAccess({ searchParams }: { searchParams: Promise<{ bereich?: string }> }) {
  const user = await requireBackoffice();
  const perms = await permsOf(user);
  const { bereich } = await searchParams;
  const label = AREA_LABEL[bereich as Area];
  const allowed = AREAS.filter(([k]) => perms[k] !== "NONE");
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <div className="text-4xl">🔒</div>
      <h1 className="mt-3 text-xl font-bold">Kein Zugriff{label ? ` auf „${label}“` : ""}</h1>
      <p className="mt-2 text-neutral-400">Deine Zugangsrolle erlaubt diesen Bereich nicht. Wenn du ihn brauchst, frag einen Systemadmin.</p>
      {allowed.length > 0 && (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {allowed.map(([k, l]) => <Link key={k} href={START[k]} className="btn-ghost">{l}</Link>)}
        </div>
      )}
    </div>
  );
}
