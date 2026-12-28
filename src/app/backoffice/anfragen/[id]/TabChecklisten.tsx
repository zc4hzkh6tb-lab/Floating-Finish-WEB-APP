import Link from "next/link";
import { prisma } from "@/lib/db";
import { CHECKLIST_STATUS, activeChecklists, checklistCount } from "@/lib/checklists";
import { addChecklist, addChecklistItem, checklistToTemplate, createChecklist, deleteChecklist, deleteChecklistItem, toggleJobChecklistItem } from "../../job-actions";
import type { Job } from "./data";
import { Card, Hidden } from "./ui";

type List = Job["checklists"][number];

function ListCard({ b, c }: { b: Job; c: List }) {
  const { done, total } = checklistCount([c]);
  const ready = total > 0 && done === total;
  const list = <><Hidden id={b.id} /><input type="hidden" name="checklistId" value={c.id} /></>;
  return (
    <details className={`ff-fold rounded-lg border ${ready ? "border-emerald-800" : "border-neutral-700"}`}>
      <summary className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
        <span className="min-w-0 flex-1 font-medium">{c.userId && `${b.staff.find((s) => s.userId === c.userId)?.user.name}: `}{c.name}</span>
        <span className={`shrink-0 tabular-nums ${ready ? "text-emerald-300" : "text-amber-300"}`}>{ready ? "✓ fertig" : `${done} von ${total}`}</span>
        <span aria-hidden className="ff-arrow text-neutral-500 transition-transform">›</span>
      </summary>
      <div className="px-3 pb-3">
        <ul className="space-y-1.5">
          {c.items.map((i) => (
            <li key={i.id} className="flex items-center gap-2">
              <form action={toggleJobChecklistItem}><Hidden id={b.id} /><input type="hidden" name="itemId" value={i.id} /><button aria-label={`${i.text}: ${i.done ? "wieder öffnen" : "abhaken"}`} className={`flex size-5 items-center justify-center rounded border text-xs ${i.done ? "border-emerald-600 bg-emerald-600/30 text-emerald-200" : "border-neutral-600"}`}>{i.done ? "✓" : ""}</button></form>
              <span className="flex-1"><span className={i.done ? "text-neutral-500 line-through" : ""}>{i.text}</span>{i.doneBy && <span className="ml-2 text-xs text-neutral-500">{i.doneBy}</span>}</span>
              <form action={deleteChecklistItem}><Hidden id={b.id} /><input type="hidden" name="itemId" value={i.id} /><button className="px-1 text-xs text-neutral-500 hover:text-red-400" aria-label={`Punkt „${i.text}“ entfernen`}>✕</button></form>
            </li>
          ))}
        </ul>
        <form action={addChecklistItem} className="mt-3 flex gap-2">{list}<input name="text" placeholder="Punkt ergänzen, nur für diesen Job" className="input !py-1 text-sm" /><button className="btn-ghost !py-1 text-sm">Ergänzen</button></form>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
          <form action={checklistToTemplate}>{list}<button className="text-amber-400">Als neue Vorlage speichern</button></form>
          <form action={deleteChecklist}>{list}<button className="text-red-400">Aus diesem Job entfernen</button></form>
        </div>
      </div>
    </details>
  );
}

export async function TabChecklisten({ b }: { b: Job }) {
  const templates = await prisma.checklistTemplate.findMany({ where: { active: true, positionId: null }, orderBy: [{ favorite: "desc" }, { sortOrder: "asc" }, { name: "asc" }] });
  const lists = activeChecklists(b.checklists, b.staff);
  const team = lists.filter((c) => !c.userId);
  const personal = lists.filter((c) => c.userId);
  const free = templates.filter((t) => !team.some((c) => c.templateId === t.id || c.name === t.name));
  const started = CHECKLIST_STATUS.includes(b.status) || b.staff.some((s) => s.status === "ZUGESAGT");
  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-400">Das Team hakt diese Listen in der Team-App unter „Checklisten“ ab, hier siehst du den Stand. Was in jeden Auftrag gehört, legst du in den <Link href="/backoffice/daten/checklisten" className="text-amber-400">Vorlagen</Link> fest.</p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Fürs ganze Team">
          <div className="space-y-2">
            {team.map((c) => <ListCard key={c.id} b={b} c={c} />)}
            {team.length === 0 && <p className="text-neutral-500">{started ? "Noch keine Liste in diesem Job." : "Die Listen aus den Vorlagen kommen von selbst dazu, sobald der Job ein Auftrag ist oder jemand zugesagt hat."}</p>}
          </div>
          <div className="mt-4 space-y-3 border-t border-neutral-800 pt-3">
            {free.length > 0 && (
              <form action={addChecklist} className="flex gap-2">
                <Hidden id={b.id} />
                <select name="templateId" aria-label="Vorlage" className="input">{free.map((t) => <option key={t.id} value={t.id}>{t.favorite ? "★ " : ""}{t.name} ({t.items.length} Punkte)</option>)}</select>
                <button className="btn-ghost whitespace-nowrap">Hinzufügen</button>
              </form>
            )}
            <details>
              <summary className="cursor-pointer text-amber-400">＋ Eigene Liste nur für diesen Job</summary>
              <form action={createChecklist} className="mt-2 space-y-2">
                <Hidden id={b.id} />
                <input name="name" placeholder="Name, z. B. Sonderaufbau Tribüne" className="input" required />
                <textarea name="items" rows={4} placeholder="Punkte, einer pro Zeile" className="input" />
                <button className="btn-ghost">Anlegen</button>
              </form>
            </details>
          </div>
        </Card>
        <Card title="Persönlich je Person">
          <div className="space-y-2">
            {personal.map((c) => <ListCard key={c.id} b={b} c={c} />)}
            {personal.length === 0 && <p className="text-neutral-500">Noch keine. Sagt jemand für eine Position zu, zu der es eine Vorlage gibt (z. B. Kamera), steht die Liste hier.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
