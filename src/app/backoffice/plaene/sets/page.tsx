import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { IconSvg, PLAN_ICONS } from "@/lib/planIcons";
import { deleteSymbolSet, saveSymbolSet } from "../actions";
import { Card, L, NewTitle, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Symbol-Sets" };

type Sym = { id: string; name: string; shape: string; color: string; kind: string; lineStyle: string };

function SymbolPicker({ symbols, selected }: { symbols: Sym[]; selected: Set<string> }) {
  const group = (s: Sym) => (s.kind === "LINE" ? "Kabel & Linien" : (PLAN_ICONS[s.shape]?.group ?? "Sonstiges"));
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {[...new Set(symbols.map(group))].map((g) => (
        <div key={g}>
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{g}</div>
          {symbols.filter((s) => group(s) === g).map((s) => (
            <label key={s.id} className="flex items-center gap-2 py-0.5 text-sm">
              <input type="checkbox" name="symbols" value={s.id} defaultChecked={selected.has(s.id)} className="size-4 accent-amber-500" />
              {s.kind === "LINE" ? <span className="inline-block h-1 w-5 rounded" style={{ background: s.color }} /> : <span className="flex size-6 items-center justify-center rounded bg-white"><IconSvg shape={s.shape} color={s.color} size={16} /></span>}
              {s.name}
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

export default async function SetsPage() {
  await requireArea("plaene");
  const [sets, symbols, teams] = await Promise.all([
    prisma.planSymbolSet.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { symbols: { select: { id: true } }, team: true } }),
    prisma.planSymbol.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.crewTeam.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const TeamSelect = ({ value }: { value?: string | null }) => (
    <select name="teamId" defaultValue={value ?? ""} className="input">
      <option value="">für alle (kein Team)</option>
      {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
  );
  return (
    <Page title="Symbol-Sets" intro="Favoriten für den Plan-Editor, z. B. je Kamerateam. Im Editor wählt man oben links das Set aus. Ist ein Set einem Team zugeordnet, öffnet es sich automatisch bei Plänen von Jobs dieses Teams.">
      {sets.map((s) => (
        <Card key={s.id}>
          <details>
            <summary className="cursor-pointer font-semibold">★ {s.name} <span className="text-sm font-normal text-neutral-500">{s.symbols.length} Symbole{s.team ? ` · ${s.team.name}` : ""}</span></summary>
            <form action={saveSymbolSet} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={s.id} />
              <div className="grid gap-3 sm:grid-cols-[2fr_2fr_100px]">
                <L label="Name"><input name="name" defaultValue={s.name} className="input" /></L>
                <L label="Team"><TeamSelect value={s.teamId} /></L>
                <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={s.sortOrder} className="input" /></L>
              </div>
              <SymbolPicker symbols={symbols} selected={new Set(s.symbols.map((x) => x.id))} />
              <SaveButton />
            </form>
            <form action={deleteSymbolSet} className="mt-2"><input type="hidden" name="id" value={s.id} /><button className="text-xs text-red-400">Set löschen</button></form>
          </details>
        </Card>
      ))}
      <Card>
        <NewTitle>Neues Symbol-Set</NewTitle>
        <form action={saveSymbolSet} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[2fr_2fr_100px]">
            <L label="Name"><input name="name" className="input" placeholder="z. B. Team Nord – kleine Anlage" required /></L>
            <L label="Team"><TeamSelect /></L>
            <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={sets.length} className="input" /></L>
          </div>
          <SymbolPicker symbols={symbols} selected={new Set()} />
          <SaveButton label="Anlegen" />
        </form>
      </Card>
    </Page>
  );
}
