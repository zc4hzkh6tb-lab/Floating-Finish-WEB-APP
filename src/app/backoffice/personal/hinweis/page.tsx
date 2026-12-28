import Link from "next/link";
import { NoticeView } from "@/app/hinweis/NoticeView";
import { prisma } from "@/lib/db";
import { EMPLOYMENT, EMPLOYMENT_KEYS, employmentOf } from "@/lib/employment";
import { requireArea } from "@/lib/gate";
import { MAX_NOTICE_DAYS, nextDue } from "@/lib/notice";
import { loadNotice } from "@/lib/noticeDb";
import { Card, Check, L, Page, SaveButton } from "../../ui";
import { saveNotice, setMissingToFreelance } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hinweis in der App" };

const day = (d: Date) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
const stamp = (d: Date) => d.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

export default async function NoticeSettings() {
  await requireArea("personal");
  const [{ notice, content, version }, users] = await Promise.all([
    loadNotice(),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, username: true, loginEnabled: true, employment: true, noticeConfirmations: { orderBy: { confirmedAt: "desc" }, take: 1 } } }),
  ]);
  const now = new Date();
  const people = users.filter((u) => { const k = employmentOf(u.employment); return k && notice.kinds.includes(k); });
  const missing = users.filter((u) => !u.employment);
  const unknown = users.filter((u) => u.employment && !employmentOf(u.employment));
  return (
    <Page title="Hinweis in der App" intro="Dieses Fenster erscheint in der Team-App und muss per Kästchen akzeptiert werden, bevor es weitergeht. Es kommt nach dem eingestellten Abstand wieder, auch wenn jemand dauerhaft angemeldet bleibt. Nach einer Textänderung müssen alle neu bestätigen.">
      {missing.length + unknown.length > 0 && (
        <div className="space-y-2 rounded-lg border border-amber-700 bg-amber-950/30 p-3 text-sm">
          {missing.length > 0 && (
            <form action={setMissingToFreelance} className="space-y-2">
              <p><b>Ohne Beschäftigungsart sieht niemand den Hinweis.</b> Es fehlt noch bei: {missing.map((u) => u.name).join(", ")}.</p>
              {missing.map((u) => <input key={u.id} type="hidden" name="userIds" value={u.id} />)}
              <button className="btn-ghost">{missing.length === 1 ? "Als freien Mitarbeiter eintragen" : `Alle ${missing.length} als freie Mitarbeiter eintragen`}</button>
            </form>
          )}
          {unknown.length > 0 && <p>Nicht erkannte Beschäftigungsart, bitte in der Personalakte auswählen: {unknown.map((u) => `${u.name} („${u.employment}“)`).join(", ")}.</p>}
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Einstellungen">
          <form action={saveNotice} key={JSON.stringify(notice)} className="space-y-3">
            <Check name="active" label="Hinweis in der App zeigen" defaultChecked={notice.active} />
            <div>
              <span className="mb-1 block text-xs text-neutral-400">Wer muss bestätigen?</span>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {EMPLOYMENT_KEYS.map((k) => (
                  <label key={k} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="kinds" value={k} defaultChecked={notice.kinds.includes(k)} className="size-4 accent-amber-500" />{EMPLOYMENT[k]}</label>
                ))}
              </div>
            </div>
            <L label="Erscheint wieder nach … Tagen" className="max-w-48"><input name="days" type="number" min={1} max={MAX_NOTICE_DAYS} required defaultValue={notice.days} className="input" /></L>
            <L label="Überschrift"><input name="title" maxLength={120} defaultValue={notice.title} className="input" /></L>
            <L label="Text. {firma} wird durch den Firmennamen ersetzt, leer = Vorschlag"><textarea name="text" rows={16} maxLength={6000} defaultValue={notice.text} className="input" /></L>
            <L label="Text am Kästchen"><input name="check" maxLength={300} defaultValue={notice.check} className="input" /></L>
            <L label="Knopf"><input name="button" maxLength={60} defaultValue={notice.button} className="input" /></L>
            <p className="text-xs text-neutral-400">Der Text ist ein Vorschlag und keine Rechtsberatung. Bitte von Steuerberatung oder Anwalt prüfen lassen. Entscheidend ist immer auch, wie ihr tatsächlich zusammenarbeitet.</p>
            <SaveButton />
          </form>
        </Card>
        <div>
          <h2 className="mb-3 font-semibold">So sieht es in der App aus</h2>
          <NoticeView content={content} button={notice.button} preview />
        </div>
      </div>
      <h2 className="pt-4 text-lg font-semibold">Bestätigungen</h2>
      {people.length === 0 && <p className="text-sm text-neutral-500">Zurzeit muss niemand bestätigen.</p>}
      {people.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="ff-cards w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400"><tr><th className="p-2">Name</th><th className="p-2">Zuletzt bestätigt</th><th className="p-2">Stand</th></tr></thead>
            <tbody>
              {people.map((u) => {
                const last = u.noticeConfirmations[0];
                const due = last && nextDue(last.confirmedAt, notice.days);
                const ok = last?.version === version && due > now;
                return (
                  <tr key={u.id} className="border-t border-neutral-800">
                    <td className="ff-main p-2"><Link href={`/backoffice/personal/${u.id}`} className="font-medium text-amber-400 hover:underline">{u.name}</Link></td>
                    <td className="p-2">{last ? stamp(last.confirmedAt) : "noch nie"}</td>
                    <td className="p-2">
                      {!u.username || !u.loginEnabled ? <span className="text-neutral-500">kein Zugang zur App</span>
                        : !notice.active ? <span className="text-neutral-500">Hinweis ist ausgeschaltet</span>
                        : ok ? <span className="text-emerald-400">bestätigt, wieder fällig am {day(due)}</span>
                        : <span className="text-amber-400">erscheint beim nächsten Öffnen der App{last && last.version !== version ? " (Text geändert)" : ""}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  );
}
