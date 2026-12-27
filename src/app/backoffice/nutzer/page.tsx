import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { AREAS, LEVELS, LEVEL_LABEL, LEVEL_SHORT, ROLE_KIND, effectivePerms, type Level } from "@/lib/perms";
import { RowLink } from "../RowLink";
import { RoleFields } from "./RoleFields";
import { Card, L, NewTitle, Page, SaveButton } from "../ui";
import { TabBar } from "../TabBar";
import { createAccess, deleteAccessRole, saveAccessRole } from "./actions";
import { approveChange, rejectChange } from "../approval-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nutzer & Zugänge" };

const TABS = [
  ["liste", "Zugänge"],
  ["neu", "Zugang anlegen"],
  ["rollen", "Rechte-Rollen"],
  ["genehmigungen", "Genehmigungen"],
] as const;

const LEVEL_STYLE: Record<Level, string> = {
  NONE: "text-neutral-600",
  VIEW: "text-sky-300",
  REQUEST: "text-amber-300",
  EDIT: "text-emerald-300",
};

export default async function NutzerPage({ searchParams }: { searchParams: Promise<{ tab?: string; fehler?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "liste";
  const pending = await prisma.changeRequest.count({ where: { status: "OFFEN" } });
  return (
    <Page title="Zugänge & Rechte" intro="Nur für Systemadmins. Jeder Zugang gehört zu einer Person aus dem Personal. Was jemand im Backoffice sehen und ändern darf, legt die Rechte-Rolle fest.">
      <TabBar label="Zugänge & Rechte" active={tab}>
        {TABS.map(([k, l]) => (
          <Link key={k} href={k === "liste" ? "/backoffice/nutzer" : `/backoffice/nutzer?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm ${tab === k ? "border-amber-500 font-semibold text-white" : "border-transparent text-neutral-400 hover:text-white"}`}>
            {l}{k === "genehmigungen" && pending > 0 && <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-xs font-bold text-black">{pending}</span>}
          </Link>
        ))}
      </TabBar>
      {sp.fehler && <p className="rounded-lg border border-red-700 bg-red-950/50 px-3 py-2 text-sm text-red-200">{sp.fehler}</p>}
      {tab === "liste" && <Liste />}
      {tab === "neu" && <Neu />}
      {tab === "rollen" && <Rollen />}
      {tab === "genehmigungen" && <Genehmigungen />}
    </Page>
  );
}

async function Liste() {
  const users = await prisma.user.findMany({ where: { username: { not: null } }, orderBy: [{ role: "asc" }, { name: "asc" }], include: { accessRole: true } });
  const without = await prisma.user.count({ where: { username: null, active: true } });
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="ff-cards w-full text-sm">
          <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
            <tr><th className="p-2">Person</th><th className="p-2">Login</th><th className="p-2">Zugangsart</th><th className="p-2">Rechte-Rolle</th><th className="p-2">Status</th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <RowLink key={u.id} href={`/backoffice/nutzer/${u.id}`} className="border-t border-neutral-800">
                <td className="ff-main p-2 font-medium">{u.name}<div className="text-xs font-normal text-neutral-500">{u.email ?? ""}</div></td>
                <td className="p-2 font-mono text-xs">{u.username}</td>
                <td className="p-2">{ROLE_KIND[u.role]}</td>
                <td className="p-2">{u.role === "PLANUNG" ? (u.accessRole?.name ?? <span className="text-neutral-400">alle Bereiche</span>) : <span className="text-neutral-600">–</span>}</td>
                <td className="p-2">
                  {!u.loginEnabled || !u.active ? <span className="text-red-400">gesperrt</span> : u.mustChangePassword ? <span className="text-amber-400">Startpasswort offen</span> : <span className="text-emerald-400">aktiv</span>}
                </td>
              </RowLink>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-neutral-500">{without} Personen im Personal haben noch keinen Zugang. Unter „Zugang anlegen“ kannst du ihnen einen geben.</p>
    </>
  );
}

async function Neu() {
  const [people, roles] = await Promise.all([
    prisma.user.findMany({ where: { username: null, active: true }, orderBy: { name: "asc" } }),
    prisma.accessRole.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);
  return (
    <Card>
      <NewTitle>Zugang anlegen</NewTitle>
      <form action={createAccess} className="grid gap-3 sm:grid-cols-2">
        <L label="Person aus dem Personal" className="sm:col-span-2">
          <select name="personId" className="input" defaultValue="">
            <option value="">– neue Person anlegen (Name unten) –</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.city ? ` (${p.city})` : ""}</option>)}
          </select>
        </L>
        <L label="Name (nur bei neuer Person)"><input name="name" className="input" /></L>
        <L label="E-Mail (nur bei neuer Person)"><input name="email" type="email" className="input" /></L>
        <L label="Benutzername (Login)"><input name="username" className="input" autoCapitalize="none" required /></L>
        <L label="Startpasswort (min. 8 Zeichen)"><input name="password" type="text" minLength={8} className="input" required /></L>
        <RoleFields roles={roles} />
        <div className="sm:col-span-2"><SaveButton label="Zugang anlegen" /></div>
      </form>
      <p className="mt-2 text-xs text-neutral-500">Beim ersten Login muss das Startpasswort geändert werden.</p>
    </Card>
  );
}

async function Rollen() {
  const roles = await prisma.accessRole.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { users: true } } } });
  const Matrix = ({ perms }: { perms?: unknown }) => {
    const p = effectivePerms("PLANUNG", perms ?? {});
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-neutral-400">
            <tr><th className="py-1 pr-2">Bereich</th>{LEVELS.map((l) => <th key={l} className="px-2 py-1 text-center">{LEVEL_LABEL[l]}</th>)}</tr>
          </thead>
          <tbody>
            {AREAS.map(([k, label, help]) => (
              <tr key={k} className="border-t border-neutral-800">
                <td className="py-1.5 pr-2">{label}<div className="text-xs text-neutral-500">{help}</div></td>
                {LEVELS.map((l) => (
                  <td key={l} className="px-2 text-center"><input type="radio" name={`p_${k}`} value={l} defaultChecked={perms ? p[k] === l : l === "VIEW"} className="size-4 accent-amber-500" /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };
  return (
    <>
      <p className="text-sm text-neutral-400">
        Je Bereich: <b className="text-sky-300">nur sehen</b>, <b className="text-amber-300">bearbeiten mit Genehmigung</b> (Änderung wird erst nach Freigabe durch einen Admin ausgeführt) oder <b className="text-emerald-300">bearbeiten</b>. Zugänge, Rechte und Genehmigungen bleiben immer Systemadmins vorbehalten.
      </p>
      {roles.map((r) => (
        <Card key={r.id}>
          <details>
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{r.name} <span className="text-xs font-normal text-neutral-500">{r._count.users} Zugänge</span></span>
              <span className="flex flex-wrap gap-x-3 text-xs">
                {AREAS.map(([k, label]) => {
                  const l = effectivePerms("PLANUNG", r.perms)[k];
                  return <span key={k} className={LEVEL_STYLE[l]} title={label}>{label.split(" ")[0]}: {LEVEL_SHORT[l]}</span>;
                })}
              </span>
            </summary>
            <form action={saveAccessRole} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={r.id} />
              <div className="grid gap-3 sm:grid-cols-[1fr_2fr_100px]">
                <L label="Name"><input name="name" defaultValue={r.name} className="input" /></L>
                <L label="Beschreibung"><input name="description" defaultValue={r.description ?? ""} className="input" /></L>
                <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={r.sortOrder} className="input" /></L>
              </div>
              <Matrix perms={r.perms} />
              <SaveButton />
            </form>
            {r._count.users === 0 && <form action={deleteAccessRole} className="mt-2"><input type="hidden" name="id" value={r.id} /><button className="text-xs text-red-400">Rolle löschen</button></form>}
          </details>
        </Card>
      ))}
      <Card>
        <NewTitle>Neue Rechte-Rolle</NewTitle>
        <form action={saveAccessRole} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_2fr_100px]">
            <L label="Name"><input name="name" className="input" placeholder="z. B. Produktionsleiter" required /></L>
            <L label="Beschreibung"><input name="description" className="input" /></L>
            <L label="Reihenfolge"><input name="sortOrder" type="number" defaultValue={roles.length} className="input" /></L>
          </div>
          <Matrix />
          <SaveButton label="Anlegen" />
        </form>
      </Card>
    </>
  );
}

async function Genehmigungen() {
  const [open, done] = await Promise.all([
    prisma.changeRequest.findMany({ where: { status: "OFFEN" }, orderBy: { createdAt: "asc" }, include: { user: true } }),
    prisma.changeRequest.findMany({ where: { status: { not: "OFFEN" } }, orderBy: { decidedAt: "desc" }, take: 30, include: { user: true } }),
  ]);
  const t = (d: Date) => d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      {open.length === 0 && <p className="text-neutral-500">Keine offenen Änderungen.</p>}
      {open.map((c) => (
        <Card key={c.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="font-semibold">{c.label}</div>
              <div className="text-xs text-neutral-400">{c.user.name} · {t(c.createdAt)}{c.url && <> · <Link href={c.url} className="text-amber-400 hover:underline">Seite ansehen</Link></>}</div>
              {c.summary && <p className="mt-2 max-w-3xl break-words rounded bg-neutral-900 p-2 text-xs text-neutral-300">{c.summary}</p>}
            </div>
            <div className="flex items-end gap-2">
              <form action={approveChange}><input type="hidden" name="id" value={c.id} /><button className="btn-primary !py-1.5 text-sm">Genehmigen & ausführen</button></form>
              <form action={rejectChange} className="flex gap-1"><input type="hidden" name="id" value={c.id} /><input name="note" placeholder="Grund (optional)" className="input !w-40 !py-1.5" /><button className="btn-ghost !py-1.5 text-red-300">Ablehnen</button></form>
            </div>
          </div>
        </Card>
      ))}
      {done.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">Änderung</th><th className="p-2">von</th><th className="p-2">Entscheidung</th></tr></thead>
            <tbody>
              {done.map((c) => (
                <tr key={c.id} className="border-t border-neutral-800">
                  <td className="p-2">{c.label}</td>
                  <td className="p-2 text-neutral-400">{c.user.name} · {t(c.createdAt)}</td>
                  <td className="p-2"><span className={c.status === "GENEHMIGT" ? "text-emerald-400" : "text-red-400"}>{c.status === "GENEHMIGT" ? "genehmigt" : c.status === "ABGELEHNT" ? "abgelehnt" : "Fehler"}</span> <span className="text-neutral-500">{c.decidedBy}{c.note ? ` · ${c.note}` : ""}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
