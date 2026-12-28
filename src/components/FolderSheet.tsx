import type { ReactNode } from "react";
import { OfferTable } from "@/app/backoffice/angebote/OfferSheet";
import PlanEditor from "@/components/PlanEditor";
import { onColor } from "@/lib/design";
import type { Folder, PartKey } from "@/lib/folder";
import type { FolderLook } from "@/lib/folderDb";
import { eur, lineSum } from "@/lib/labels";
import { NEED_AREAS } from "@/lib/needs";

/* eslint-disable @next/next/no-img-element -- Bilder kommen fertig verkleinert aus der Datenbank */

export const partId = (k: PartKey | "start" | "bestaetigen") => (k === "bestaetigen" ? k : `mappe-${k}`);
const pageCls = "relative px-6 py-8 sm:px-10 sm:py-10 print:p-0 print:break-before-page first:print:break-before-auto";

function Heading({ children }: { children: ReactNode }) {
  return <h2 className="mb-4 border-b-4 pb-2 text-2xl font-bold" style={{ borderColor: "var(--ff-accent)" }}>{children}</h2>;
}

function Needs({ f }: { f: Folder }) {
  const areas = [...Object.keys(NEED_AREAS), ...f.needs.map((n) => n.area)].filter((a, i, l) => l.indexOf(a) === i && f.needs.some((n) => n.area === a));
  const amount = (n: Folder["needs"][number]) => n.amount ?? (n.area === "STROM" ? "wird noch abgestimmt" : "");
  return (
    <table className="w-full">
      <thead><tr className="border-b-2 border-black text-left"><th className="w-24 sm:w-32 py-1">Bereich</th><th>Was</th><th className="hidden sm:table-cell">Menge / Leistung</th><th className="hidden sm:table-cell">Wo</th></tr></thead>
      <tbody>
        {areas.flatMap((a) => f.needs.filter((n) => n.area === a).map((n, i) => (
          <tr key={`${a}${i}`} className="border-b border-neutral-300 align-top">
            <td className="py-2 pr-2 font-bold">{i === 0 ? (NEED_AREAS[a] ?? a) : ""}</td>
            <td className="py-2 pr-2">{n.name}<div className="text-neutral-600 empty:hidden sm:hidden">{[amount(n), n.place].filter(Boolean).join(", ")}</div></td>
            <td className="hidden py-2 pr-2 sm:table-cell">{amount(n)}</td>
            <td className="hidden py-2 sm:table-cell">{n.place}</td>
          </tr>
        )))}
      </tbody>
    </table>
  );
}

function Part({ k, f }: { k: PartKey; f: Folder }) {
  if (k === "beistellung") return <Needs f={f} />;
  if (k === "angebot")
    return (
      <>
        <div className="flex flex-wrap justify-between gap-4">
          <div className="whitespace-pre-line">{f.job.recipient.join("\n")}</div>
          <div className="text-right text-xs">
            <div className="font-bold">{f.company.name}</div>
            <div className="whitespace-pre-line">{f.company.address}</div>
            <div>{f.company.contact}</div>
            <div className="mt-2">Angebot A-{f.offer.number} · Projekt #{f.job.number}<br />Datum {f.offer.date}{f.offer.validUntil && <><br />gültig bis {f.offer.validUntil}</>}</div>
          </div>
        </div>
        <h3 className="mt-6 text-lg font-bold">{f.offer.title}{f.offer.variant ? ` – Variante ${f.offer.variant}` : ""}</h3>
        {f.offer.intro && <><p className="mt-3">Sehr geehrte Damen und Herren,</p><p className="mt-2 whitespace-pre-line">{f.offer.intro}</p></>}
        <div className="overflow-x-auto"><div className="min-w-[30rem]"><OfferTable items={f.offer.items} vatRate={f.offer.vatRate} /></div></div>
        {f.offer.outro && <p className="mt-8 whitespace-pre-line">{f.offer.outro}</p>}
        <p className="mt-4">Mit freundlichen Grüßen<br />{f.company.name}</p>
      </>
    );
  if (k === "material")
    return (
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {f.material.map((g) => (
          <div key={g.group} data-keep>
            <h3 className="mb-1 font-bold">{g.group}</h3>
            <ul>{g.items.map((i, n) => <li key={n} className="flex gap-2 border-b border-neutral-300 py-1"><span className="w-16 shrink-0 text-right tabular-nums">{i.quantity.toLocaleString("de-DE")} {i.unit}</span><span>{i.name}</span></li>)}</ul>
          </div>
        ))}
      </div>
    );
  if (k === "plan")
    return (
      <div className="space-y-8">
        {f.plans.map((p) => (
          <div key={p.id}>
            <h3 className="mb-2 text-lg font-bold">{p.name}</h3>
            <PlanEditor symbols={[]} initial={p.data} readOnly paper />
            {p.connections.length > 0 && (
              <div className="mt-4" data-keep>
                <h3 className="mb-1 font-bold">Anschlüsse in diesem Plan</h3>
                <table className="w-full"><tbody>{p.connections.map((c, i) => <tr key={i} className="border-b border-neutral-300"><td className="w-32 py-1.5 font-bold">{NEED_AREAS[c.area]}</td><td className="w-20">{c.label}</td><td>{c.name}</td></tr>)}</tbody></table>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  return f.led ? (
    <>
      <table className="w-full"><tbody>{f.led.rows.map(([a, b]) => <tr key={a} className="border-b border-neutral-300 align-top"><td className="w-48 py-2 font-bold">{a}</td><td className="py-2">{b}</td></tr>)}</tbody></table>
      {f.led.terms && <div className="mt-6" data-keep><h3 className="mb-1 font-bold">Hinweis zum eigenen Ständerwerk</h3><p className="whitespace-pre-line text-xs">{f.led.terms}</p></div>}
    </>
  ) : null;
}

/**
 * Auftraggebermappe: erste Seite mit Kurztext und Inhalt, dann die Beistellungen mit der Bestätigung, danach die Unterlagen.
 * only zeigt einen einzelnen Teil. confirm steht nur auf dem Bildschirm, im PDF steht dort ein Knopf mit Link.
 */
export function FolderSheet({ f, look, link, portal, confirm, controls, only }: { f: Folder; look: FolderLook; link?: string | null; portal?: string | null; confirm?: ReactNode; controls?: ReactNode; only?: PartKey }) {
  const parts = only ? f.parts.filter((p) => p.key === only) : f.parts;
  const gross = f.offer.items.reduce((n, i) => n + lineSum(i), 0) * (1 + f.offer.vatRate / 100);
  const first = f.parts[0]?.key === "beistellung" ? "beistellung" : null;
  const confirmBox = !only && (confirm || link) && (
    <div id={partId("bestaetigen")} className="mt-8 scroll-mt-4" data-keep>
      {confirm && <div className="print:hidden">{confirm}</div>}
      {link && (
        <div data-pdf-only className="rounded-lg border-2 p-5" style={{ borderColor: "var(--ff-accent)" }}>
          <h2 className="text-xl font-bold">{f.confirmTitle}</h2>
          <p className="mt-2 whitespace-pre-line">{f.confirmText}</p>
          <a href={`${link}#bestaetigen`} className="mt-4 block rounded-lg px-5 py-3 text-center text-base font-bold" style={{ background: "var(--ff-accent)", color: "var(--ff-on-accent)" }}>Jetzt Angebot verbindlich bestätigen</a>
          <p className="mt-2 break-all text-center text-[10px] text-neutral-600">{link}</p>
        </div>
      )}
    </div>
  );
  return (
    <div
      data-doc-sheet
      data-letterhead={look.letterhead ?? undefined}
      data-footer={`${f.company.name} · Angebot A-${f.offer.number} · ${f.job.eventName}`.slice(0, 110)}
      className="mx-auto min-h-screen max-w-3xl bg-white text-[13px] text-black print:max-w-none"
      style={{ "--ff-accent": look.accent, "--ff-on-accent": onColor(look.accent) } as React.CSSProperties}
    >
      {controls && <div className="flex flex-wrap items-center gap-2 border-b border-neutral-300 px-6 py-3 sm:px-10 print:hidden">{controls}</div>}
      {!only && (
        <section data-doc-page id={partId("start")} className={pageCls}>
          <div className="flex items-center justify-between gap-4">
            {look.logo ? <img src={look.logo} alt={look.logoText} className="h-14 max-w-[60%] object-contain object-left" /> : <div className="text-xl font-bold">{look.logoText}</div>}
            <div className="text-right text-xs">Angebot A-{f.offer.number}<br />{f.offer.date}</div>
          </div>
          {look.cover && <img src={look.cover} alt="" className="mt-6 h-56 w-full rounded-lg object-cover" />}
          <p className="mt-8 font-bold uppercase tracking-wide text-neutral-600">{f.title}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight">{f.job.eventName}</h1>
          <p className="mt-2 text-sm">{f.job.organizer} · {f.job.location}</p>
          <p className="text-sm">{f.job.days.join(" | ")}</p>
          <p className="mt-6 whitespace-pre-line text-[15px] leading-relaxed">{f.summary}</p>
          <div className="mt-6 flex items-baseline justify-between border-y-2 border-black py-2 text-lg font-bold"><span>Gesamtpreis inkl. MwSt.</span><span>{eur(gross)}</span></div>
          <h2 className="mt-8 text-lg font-bold">Das steht in dieser Mappe</h2>
          <ol className="mt-2">
            {f.parts.map((p, i) => <li key={p.key} className="border-b border-neutral-300"><a href={`#${partId(p.key)}`} className="flex gap-3 py-2"><span className="w-5 font-bold">{i + 1}</span>{p.title}</a></li>)}
          </ol>
          {portal && (
            <p className="mt-5 text-sm" data-keep>
              Diese Mappe, alle Termine und weitere Dokumente liegen in Ihrem <a href={portal} className="font-bold underline">Kundenportal</a>. Dort können Sie auch Logos und Dateien für uns hochladen.
              <span data-pdf-only className="mt-1 break-all text-[10px] text-neutral-600">{portal}</span>
            </p>
          )}
          {!first && confirmBox}
        </section>
      )}
      {parts.map((p) => (
        <section key={p.key} data-doc-page id={partId(p.key)} className={`${pageCls} scroll-mt-4`}>
          <Heading>{p.title}</Heading>
          {only && <p className="-mt-2 mb-4 text-xs text-neutral-600">{f.job.eventName} · {f.job.location} · {f.job.days.join(" | ")}</p>}
          <Part k={p.key} f={f} />
          {p.key === first && confirmBox}
        </section>
      ))}
      <p className="mx-6 border-t border-neutral-300 py-4 text-center text-[10px] text-neutral-500 sm:mx-10">{f.company.name} · {f.company.contact} · {f.company.bank}</p>
    </div>
  );
}
