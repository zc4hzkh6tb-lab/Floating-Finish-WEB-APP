import { requireArea } from "@/lib/gate";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ROLE_KIND } from "@/lib/perms";
import { EMPLOYMENT, EMPLOYMENT_KEYS, employmentOf, type Employment } from "@/lib/employment";
import { EmploymentSelect } from "./EmploymentSelect";
import { Filters } from "../Filters";
import { RowLink } from "../RowLink";
import { createPerson } from "./actions";
import { L, Page } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Personal" };

const age = (d: Date | null) => (d ? Math.floor((Date.now() - d.getTime()) / (365.25 * 864e5)) : null);

export default async function PersonalPage({ searchParams }: { searchParams: Promise<{ pos?: string; qual?: string; lic?: string; q?: string; art?: string; sort?: string }> }) {
  await requireArea("personal");
  const sp = await searchParams;
  const where: Prisma.UserWhereInput = {
    ...(sp.q ? { OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { city: { contains: sp.q, mode: "insensitive" } }] } : {}),
    ...(sp.pos ? { positions: { some: { id: sp.pos } } } : {}),
    ...(sp.qual ? { qualifications: { some: { id: sp.qual } } } : {}),
    ...(sp.lic ? { licenses: { some: { id: sp.lic } } } : {}),
  };
  const [all, positions, quals, lics] = await Promise.all([
    prisma.user.findMany({ where, orderBy: [{ active: "desc" }, { name: "asc" }], include: { positions: true, qualifications: true, licenses: true, staffRequests: { where: { status: "ZUGESAGT" }, select: { days: true } } } }),
    prisma.position.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.qualification.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.licenseClass.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const art = EMPLOYMENT_KEYS.find((k) => k === sp.art) ?? (sp.art === "ohne" ? "ohne" : null);
  const people = all.map((p) => ({ ...p, kind: employmentOf(p.employment) })).filter((p) => !art || (p.kind ?? "ohne") === art);
  if (sp.sort === "art") {
    const place = (k: Employment | null) => (k ? EMPLOYMENT_KEYS.indexOf(k) : EMPLOYMENT_KEYS.length);
    people.sort((a, b) => Number(b.active) - Number(a.active) || place(a.kind) - place(b.kind) || a.name.localeCompare(b.name, "de"));
  }
  const sel = (name: string, value: string | undefined, items: { id: string; name: string }[]) => (
    <select name={name} defaultValue={value ?? ""} className="input"><option value="">alle</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
  );
  return (
    <Page title="Mitarbeiter" intro="Alle Personen mit Personalakte. Ob jemand einen Login hat und was er darf, legt ein Systemadmin unter „Nutzer & Zugänge“ fest.">
      <Filters active={[art, sp.sort === "art", sp.pos, sp.qual, sp.lic].filter(Boolean).length} search={<L label="Suche" className="min-w-0 flex-1 lg:min-w-48"><input name="q" type="search" defaultValue={sp.q} className="input" placeholder="Name oder Ort" /></L>}>
        <L label="Beschäftigungsart">
          <select name="art" defaultValue={art ?? ""} className="input"><option value="">alle</option>{EMPLOYMENT_KEYS.map((k) => <option key={k} value={k}>{EMPLOYMENT[k]}</option>)}<option value="ohne">ohne Angabe</option></select>
        </L>
        <L label="Sortieren nach">
          <select name="sort" defaultValue={sp.sort === "art" ? "art" : ""} className="input"><option value="">Name</option><option value="art">Beschäftigungsart</option></select>
        </L>
        <L label="Position">{sel("pos", sp.pos, positions)}</L>
        <L label="Qualifikation">{sel("qual", sp.qual, quals)}</L>
        <L label="Führerschein">{sel("lic", sp.lic, lics)}</L>
      </Filters>
      <details className="rounded-xl border border-neutral-800 p-3">
        <summary className="cursor-pointer text-sm text-amber-400">+ Neue Person anlegen (ohne Zugang)</summary>
        <form action={createPerson} className="mt-3 grid gap-3 sm:grid-cols-3">
          <L label="Name"><input name="name" className="input" required /></L>
          <L label="Beschäftigungsart"><EmploymentSelect value="Freier Mitarbeiter" /></L>
          <L label="Wohnort"><input name="city" className="input" /></L>
          <L label="Telefon"><input name="phone" className="input" /></L>
          <L label="E-Mail"><input name="email" type="email" className="input" /></L>
          <div className="flex items-end"><button className="btn-primary">Anlegen</button></div>
        </form>
      </details>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
            <tr><th className="p-2">Name</th><th className="p-2">Beschäftigung</th><th className="p-2">Zugang</th><th className="p-2">Ort</th><th className="p-2">Alter</th><th className="p-2">Positionen</th><th className="p-2">Qualifikationen</th><th className="p-2">FS</th><th className="p-2 text-right">Einsatztage</th></tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <RowLink key={p.id} href={`/backoffice/personal/${p.id}`} className={`border-t border-neutral-800 ${p.active ? "" : "opacity-50"}`}>
                <td className="ff-main p-2"><Link href={`/backoffice/personal/${p.id}`} className="font-medium text-amber-400 hover:underline">{p.name}</Link></td>
                <td className="p-2">{p.kind ? EMPLOYMENT[p.kind] : p.employment || <span className="text-amber-400">ohne Angabe</span>}</td>
                <td className="p-2 text-xs">{p.username ? <span className={p.loginEnabled ? "text-emerald-400" : "text-red-400"}>{ROLE_KIND[p.role]}{p.loginEnabled ? "" : " (gesperrt)"}</span> : <span className="text-neutral-500">kein Zugang</span>}</td>
                <td className="p-2">{p.city ?? "–"}</td>
                <td className="p-2">{age(p.birthDate) ?? "–"}</td>
                <td className="p-2">{p.positions.map((x) => x.name).join(", ") || "–"}</td>
                <td className="p-2">{p.qualifications.map((x) => x.name).join(", ") || "–"}</td>
                <td className="p-2">{p.licenses.map((x) => x.name).join(", ") || "–"}</td>
                <td className="p-2 text-right">{p.staffRequests.reduce((n, r) => n + r.days.length, 0)}</td>
              </RowLink>
            ))}
          </tbody>
        </table>
      </div>
    </Page>
  );
}
