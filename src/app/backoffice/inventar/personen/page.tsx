import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireArea } from "@/lib/gate";
import { Card, NewTitle, Page } from "../../ui";
import { Holdings } from "./Holdings";
import { holdingData } from "./data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Material bei Personen" };

export default async function PeopleStockPage() {
  const { level } = await requireArea("material");
  const [{ rows, positions, sites, articles }, people] = await Promise.all([holdingData({}), prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } })]);
  const byUser = new Map<string, typeof rows>();
  for (const r of rows) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r]);
  const shared = { positions, sites, articles, readOnly: level === "VIEW" };
  return (
    <Page
      title="Material bei Personen"
      intro={<>Was jemand zu Hause hat, bleibt im Inventar, ist aber nicht frei buchbar. Es kommt mit, sobald die Person auf einer Position mit eigenem Material zusagt.{positions.length > 0 && <> Solche Positionen: {positions.map((p) => p.name).join(", ")}.</>}</>}
      actions={<Link href="/backoffice/daten/positionen" className="btn-ghost">Positionen</Link>}
    >
      {positions.length === 0 && <p className="rounded-lg border border-amber-800 bg-amber-500/5 px-3 py-2 text-sm text-amber-100">Noch keine Position bringt eigenes Material mit. Setze den Haken z. B. bei der Startkamera unter <Link href="/backoffice/daten/positionen" className="text-amber-400 underline">Positionen</Link>.</p>}
      {[...byUser].map(([userId, list]) => (
        <Card key={userId}>
          <h2 className="mb-1 font-semibold"><Link href={`/backoffice/personal/${userId}`} className="hover:text-amber-300">{list[0].user}</Link></h2>
          <Holdings {...shared} rows={list} userId={userId} />
        </Card>
      ))}
      {!shared.readOnly && (
        <Card>
          <NewTitle>Material einer weiteren Person zuordnen</NewTitle>
          <Holdings {...shared} rows={[]} people={people} hideEmpty />
        </Card>
      )}
    </Page>
  );
}
