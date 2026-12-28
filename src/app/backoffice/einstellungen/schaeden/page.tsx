import Link from "next/link";
import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { deleteDamageRule, saveDamageRule } from "@/app/damage-actions";
import { eur } from "@/lib/labels";
import { mailConfigured } from "@/lib/mail";
import { PHYSICAL } from "@/lib/stock";
import { DeleteButton, Fold, L, Page, SaveButton } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Regeln für Schadensmeldungen" };

export default async function DamageRulesPage({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  const { level } = await requireArea("einstellungen");
  const ro = level === "VIEW";
  const sp = await searchParams;
  const [rules, people, teams, noPrice] = await Promise.all([
    prisma.damageRule.findMany({ orderBy: { createdAt: "asc" }, include: { team: true, users: { orderBy: { name: "asc" }, select: { id: true, name: true } } } }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, loginEnabled: true, username: true, _count: { select: { pushSubs: true } } } }),
    prisma.crewTeam.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    prisma.article.count({ where: { active: true, purchasePrice: null, ...PHYSICAL } }),
  ]);
  type Rule = (typeof rules)[number];
  const mail = mailConfigured();
  const reach = (p: (typeof people)[number]) => (p._count.pushSubs ? "🔔 Push an" : mail && p.email ? "✉ E-Mail" : p.username && p.loginEnabled ? "nur in der App" : "nicht erreichbar");
  const when = (r: Rule) => {
    const c = [r.team && `Material von ${r.team.name}`, r.minPrice !== null && `Geräte über ${eur(r.minPrice)}`].filter(Boolean);
    return c.length ? `Bei: ${c.join(" und ")}` : "Bei jedem Schaden";
  };
  const who = (r: Rule) => [...r.users.map((u) => u.name), r.teamMembers && (r.team ? `Stammpersonal von ${r.team.name}` : "Stammpersonal des zuständigen Teams")].filter(Boolean).join(", ") || "niemand";
  const form = (r?: Rule) => (
    <form action={saveDamageRule}>
      <fieldset disabled={ro} className="space-y-4">
        <input type="hidden" name="ruleId" value={r?.id ?? ""} />
        <div className="grid gap-3 sm:grid-cols-2">
          <L label="Wenn das Material gehört zu"><select name="teamId" defaultValue={r?.teamId ?? ""} className="input"><option value="">egal, jedes Team</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></L>
          <L label="und der Kaufpreis je Gerät liegt über (€)"><input name="minPrice" inputMode="decimal" defaultValue={r?.minPrice?.toLocaleString("de-DE") ?? ""} placeholder="leer = egal" className="input" /></L>
        </div>
        <div>
          <p className="mb-2 text-xs text-neutral-400">dann bekommen die Meldung</p>
          <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((p) => (
              <label key={p.id} className="ff-tap flex items-center gap-2 text-sm">
                <input type="checkbox" name="users" value={p.id} defaultChecked={r?.users.some((u) => u.id === p.id)} className="size-4 accent-amber-500" />
                {p.name}<span className="text-xs text-neutral-500">{reach(p)}</span>
              </label>
            ))}
          </div>
          <label className="ff-tap mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" name="teamMembers" defaultChecked={r?.teamMembers} className="size-4 accent-amber-500" />
            das ganze Stammpersonal des Teams, dem das Material gehört
          </label>
        </div>
        {!ro && <SaveButton label={r ? "Speichern" : "Regel anlegen"} />}
      </fieldset>
    </form>
  );
  return (
    <Page
      title="Wer bekommt Schadensmeldungen?"
      back={<Link href="/backoffice/inventar/schaeden" className="text-amber-400">← Schäden</Link>}
      intro="Wer einen Schaden meldet, wählt keine Empfänger. Das entscheiden allein diese Regeln. Es gelten alle Regeln, die passen, und jeder bekommt die Meldung nur einmal. Passt keine Regel, geht sie an die Admins. Welchem Team das Material gehört, ergibt sich aus Lagerort und Job. Push geht an alle, die in der Team-App unter Profil die Benachrichtigungen eingeschaltet haben, sonst per E-Mail, sobald der Mailversand eingerichtet ist. In der App steht die Meldung in jedem Fall."
    >
      {sp.ok && <p className="rounded-lg bg-emerald-600/20 px-3 py-2 text-sm text-emerald-400">Regel gespeichert.</p>}
      {sp.fehler && <p className="rounded-lg bg-red-600/20 px-3 py-2 text-sm text-red-400">Bitte mindestens eine Person oder das Stammpersonal auswählen. Die Regel wurde nicht gespeichert.</p>}
      {rules.length === 0 && <p className="text-sm text-neutral-400">Noch keine Regeln. Bis dahin bekommen die Admins jede Meldung.</p>}
      {rules.map((r) => (
        <Fold key={r.id} title={when(r)} meta={`→ ${who(r)}`}>
          {form(r)}
          {!ro && <div className="mt-3"><DeleteButton action={deleteDamageRule} id={r.id} label="Regel löschen" /></div>}
        </Fold>
      ))}
      {!ro && <Fold key={`neu-${rules.length}`} isNew title="Neue Regel" open={rules.length === 0 || !!sp.fehler}>{form()}</Fold>}
      {noPrice > 0 && rules.some((r) => r.minPrice !== null) && <p className="text-sm text-amber-300">{noPrice} Artikel haben noch keinen Kaufpreis. Dort greifen Regeln mit Preisgrenze erst, wenn der Preis im Inventar steht.</p>}
    </Page>
  );
}
