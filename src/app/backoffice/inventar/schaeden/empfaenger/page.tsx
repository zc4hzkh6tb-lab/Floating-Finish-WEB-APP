import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { saveDamageRecipients } from "@/app/damage-actions";
import { mailConfigured } from "@/lib/mail";
import { Card, Page, SaveButton } from "../../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Schäden: Wer wird benachrichtigt?" };

export default async function DamageRecipientsPage() {
  const { level } = await requireArea("material");
  const ro = level === "VIEW";
  const [people, teams, always] = await Promise.all([
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, loginEnabled: true, username: true, _count: { select: { pushSubs: true } } } }),
    prisma.crewTeam.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { members: { where: { active: true }, select: { id: true, name: true } }, damageRecipients: { select: { userId: true } } } }),
    prisma.damageRecipient.findMany({ where: { teamId: null }, select: { userId: true } }),
  ]);
  const mail = mailConfigured();
  const reach = (p: (typeof people)[number]) => (p._count.pushSubs ? "🔔 Push an" : mail && p.email ? "✉ E-Mail" : p.username && p.loginEnabled ? "nur in der App" : "nicht erreichbar");
  const boxes = (selected: Set<string>) => (
    <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
      {people.map((p) => (
        <label key={p.id} className="ff-tap flex items-center gap-2 text-sm">
          <input type="checkbox" name="users" value={p.id} defaultChecked={selected.has(p.id)} disabled={ro} className="size-4 accent-amber-500" />
          {p.name}<span className="text-xs text-neutral-500">{reach(p)}</span>
        </label>
      ))}
    </div>
  );
  return (
    <Page
      title="Wer wird bei Schäden benachrichtigt?"
      intro="Push geht an alle, die in der Team-App unter Profil die Benachrichtigungen eingeschaltet haben. Wer kein Push hat, bekommt eine E-Mail, sobald der Mailversand eingerichtet ist. In der App steht die Meldung in jedem Fall. Ist niemand zuständig, bekommen die Admins die Meldung."
    >
      <Card title="Immer, bei jedem Schaden">
        <form action={saveDamageRecipients} className="space-y-3">
          {boxes(new Set(always.map((x) => x.userId)))}
          {!ro && <SaveButton />}
        </form>
      </Card>
      {teams.map((t) => (
        <Card key={t.id}>
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><span className="inline-block size-3 rounded-full" style={{ background: t.color }} />Nur bei Material von {t.name}</h2>
          <form action={saveDamageRecipients} className="space-y-3">
            <input type="hidden" name="teamId" value={t.id} />
            <label className="ff-tap flex items-start gap-2 text-sm">
              <input type="checkbox" name="members" defaultChecked={t.damageNotifyMembers} disabled={ro} className="mt-0.5 size-4 accent-amber-500" />
              <span>Ganzes Stammpersonal <span className="text-neutral-500">({t.members.map((m) => m.name).join(", ") || "noch niemand eingetragen"})</span></span>
            </label>
            <p className="text-xs text-neutral-400">Zusätzlich diese Personen:</p>
            {boxes(new Set(t.damageRecipients.map((x) => x.userId)))}
            {!ro && <SaveButton />}
          </form>
        </Card>
      ))}
    </Page>
  );
}
