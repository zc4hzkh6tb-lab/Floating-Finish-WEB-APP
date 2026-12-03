import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { AREAS, LEVEL_LABEL, effectivePerms } from "@/lib/perms";
import { Back, Card, L, Page, SaveButton } from "../../ui";
import { RoleFields } from "../RoleFields";
import { removeAccess, resetPassword, updateAccess } from "../actions";

export const dynamic = "force-dynamic";

export default async function AccessPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fehler?: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  const { fehler } = await searchParams;
  const [u, roles] = await Promise.all([
    prisma.user.findUnique({ where: { id }, include: { accessRole: true } }),
    prisma.accessRole.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);
  if (!u || !u.username) notFound();
  const self = u.id === me.id;
  const perms = effectivePerms(u.role, u.role === "PLANUNG" ? u.accessRole?.perms : undefined);
  return (
    <Page title={`Zugang: ${u.name}`} intro={<Back href="/backoffice/nutzer" label="Alle Zugänge" />} actions={<Link href={`/backoffice/personal/${u.id}`} className="btn-ghost">Personalakte öffnen</Link>}>
      {fehler && <p className="rounded-lg border border-red-700 bg-red-950/50 px-3 py-2 text-sm text-red-200">{fehler}</p>}
      <Card>
        <form action={updateAccess} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={u.id} />
          <L label="Benutzername (Login)"><input name="username" defaultValue={u.username} className="input" autoCapitalize="none" /></L>
          <label className="flex items-end gap-2 pb-2 text-sm">
            {self ? <span className="text-neutral-500">Deinen eigenen Zugang kannst du nicht sperren.</span> : <><input type="checkbox" name="loginEnabled" defaultChecked={u.loginEnabled} className="size-4 accent-amber-500" />Anmeldung erlaubt</>}
          </label>
          <RoleFields roles={roles} role={u.role} accessRoleId={u.accessRoleId} disabled={self} />
          <div className="sm:col-span-2"><SaveButton /></div>
        </form>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Wirksame Rechte im Backoffice</h2>
        {u.role === "TEAM" ? (
          <p className="text-sm text-neutral-400">Kein Backoffice. In der Team-App sieht {u.name} nur Jobs, zu denen er oder sie angefragt ist, dazu Kalender, Chat und Checklisten.</p>
        ) : (
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {AREAS.map(([k, label]) => <li key={k} className="flex justify-between gap-2 border-b border-neutral-900 py-1"><span>{label}</span><span className="text-neutral-400">{LEVEL_LABEL[perms[k]]}</span></li>)}
          </ul>
        )}
      </Card>
      <Card>
        <form action={resetPassword} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={u.id} />
          <L label="Neues Startpasswort (min. 8 Zeichen)"><input name="password" type="text" minLength={8} className="input" required /></L>
          <button className="btn-ghost">Passwort zurücksetzen</button>
        </form>
        {u.mustChangePassword && <p className="mt-2 text-xs text-amber-400">Startpasswort wurde noch nicht geändert.</p>}
      </Card>
      {!self && (
        <form action={removeAccess}>
          <input type="hidden" name="id" value={u.id} />
          <button className="btn-ghost !border-red-900 text-red-400">Zugang entfernen (Person bleibt im Personal)</button>
        </form>
      )}
    </Page>
  );
}
