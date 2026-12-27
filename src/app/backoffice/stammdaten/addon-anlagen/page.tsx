import { Fragment } from "react";
import Link from "next/link";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { saveAddonFit } from "../../actions";
import { Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add-ons je Anlage" };

export default async function AddonAnlagenPage() {
  await requireArea("buchungstool");
  const [rigs, categories] = await Promise.all([
    prisma.rig.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { packages: { where: { active: true }, orderBy: { sortOrder: "asc" } }, excludedAddons: true } }),
    prisma.addonCategory.findMany({ orderBy: { sortOrder: "asc" }, include: { addons: { where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } } }),
  ]);
  const blocked = new Set(rigs.flatMap((r) => r.excludedAddons.map((e) => `${r.id}:${e.addonId}`)));
  return (
    <Page title="Add-ons je Anlage" intro="Haken gesetzt = das Add-on geht mit dieser Anlage. Ohne Haken ist es in der Buchungsanfrage bei allen Paketen mit dieser Anlage ausgegraut und lässt sich auch im Job nicht hinzufügen. Neue Add-ons und Anlagen sind zuerst überall erlaubt.">
      {rigs.length === 0 ? (
        <p className="text-sm text-neutral-400">Noch keine Anlage angelegt. <Link href="/backoffice/anlagen" className="text-amber-400 hover:underline">Zu den Anlagen</Link></p>
      ) : (
        <form action={saveAddonFit} className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-neutral-700">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-700 text-left">
                  <th className="p-3 font-semibold">Add-on</th>
                  {rigs.map((r) => (
                    <th key={r.id} className="p-3 text-center font-semibold">
                      {r.name}
                      <div className="text-xs font-normal text-neutral-500">{r.packages.length ? `Paket ${r.packages.map((p) => p.name).join(", ")}` : "in keinem Paket"}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {categories.filter((c) => c.addons.length).map((c) => (
                  <Fragment key={c.id}>
                    <tr className="bg-neutral-900"><th colSpan={rigs.length + 1} className="px-3 py-2 text-left text-xs font-semibold text-neutral-400">{c.name}</th></tr>
                    {c.addons.map((a) => (
                      <tr key={a.id} className="border-t border-neutral-800">
                        <td className="px-3 py-2">{a.name}</td>
                        {rigs.map((r) => {
                          const key = `${r.id}:${a.id}`;
                          return (
                            <td key={r.id} className="p-0 text-center">
                              <input type="hidden" name="pair" value={key} />
                              <label className="block cursor-pointer px-3 py-2">
                                <input key={String(blocked.has(key))} type="checkbox" name="ok" value={key} defaultChecked={!blocked.has(key)} aria-label={`${a.name} mit ${r.name}`} className="size-4 accent-amber-500" />
                              </label>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <SaveButton />
        </form>
      )}
    </Page>
  );
}
