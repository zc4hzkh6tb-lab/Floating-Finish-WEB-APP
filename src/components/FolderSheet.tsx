import type { ReactNode } from "react";
import { DocFrame, DocLogo, DocPage, DocPages, Rich, type Vars } from "@/components/docs/DocSheet";
import { OfferTable } from "@/components/docs/content";
import PlanEditor from "@/components/PlanEditor";
import { MAPPE_BLOCKS, companyVars, fillDoc, lookPaper, type DocBlock, type DocLook } from "@/lib/docDesign";
import type { Folder, PartKey } from "@/lib/folder";
import { eur, lineSum } from "@/lib/labels";
import { NEED_AREAS } from "@/lib/needs";

export const partId = (k: PartKey | "bestaetigen") => (k === "bestaetigen" ? k : `mappe-${k}`);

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

function Text({ children, className = "" }: { children?: string; className?: string }) {
  if (!children) return null;
  return <div className={`space-y-2 ${className}`}>{children.split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line"><Rich>{p}</Rich></p>)}</div>;
}

function Part({ k, f, before, own }: { k: PartKey; f: Folder; before?: string; own: boolean }) {
  if (k === "beistellung") return <Needs f={f} />;
  if (k === "angebot")
    return (
      <>
        <div className="flex flex-wrap justify-between gap-4">
          <div className="whitespace-pre-line">{f.job.recipient.join("\n")}</div>
          <div className="text-right text-xs">
            {own && <><div className="font-bold">{f.company.name}</div><div className="whitespace-pre-line">{f.company.address}</div><div>{f.company.contact}</div></>}
            <div className="mt-2">Angebot A-{f.offer.number} · Projekt #{f.job.number}<br />Datum {f.offer.date}{f.offer.validUntil && <><br />gültig bis {f.offer.validUntil}</>}</div>
          </div>
        </div>
        <h3 className="mt-6 text-lg font-bold">{f.offer.title}{f.offer.variant ? ` – Variante ${f.offer.variant}` : ""}</h3>
        <Text className="mt-3">{before}</Text>
        <div className="mt-6 overflow-x-auto"><div className="min-w-[30rem]"><OfferTable items={f.offer.items} vatRate={f.offer.vatRate} o={f.options} /></div></div>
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

/** Vor dem Baukasten bestätigte Mappen haben noch keine Texte je Teil. */
const partTexts = (f: Folder, p: Folder["parts"][number]) =>
  p.before !== undefined || p.key !== "angebot" ? p : { ...p, before: f.offer.intro ? `Sehr geehrte Damen und Herren,\n\n${f.offer.intro}` : "", after: [f.offer.outro, `Mit freundlichen Grüßen\n${f.company.name}`].filter(Boolean).join("\n\n") };

const folderGross = (f: Folder) => f.offer.items.reduce((n, i) => n + lineSum(i), 0) * (1 + f.offer.vatRate / 100);
export const folderVars = (f: Folder): Vars => ({
  ...companyVars(f.company), mappe: f.title, titel: f.title, nummer: `A-${f.offer.number}`, datum: f.offer.date, projekt: `#${f.job.number}`, veranstaltung: f.job.eventName, veranstalter: f.job.organizer,
  ort: f.job.location, termin: f.job.days.join(" | "), ansprechpartner: f.job.contact.split(" · ")[0], summe: eur(folderGross(f)),
});

/**
 * Auftraggebermappe: erste Seite, dann die Beistellungen mit der Bestätigung, danach die Unterlagen. Aufbau und Texte kommen aus f.blocks,
 * damit eine bestätigte Mappe genau so bleibt; nur das Aussehen (look) folgt der aktuellen Gestaltung der Dokumente.
 * only zeigt einen einzelnen Teil. confirm steht nur auf dem Bildschirm, im PDF steht dort ein Knopf mit Link.
 */
export function FolderSheet({ f, look: current, link, portal, confirm, controls, only }: { f: Folder; look: DocLook; link?: string | null; portal?: string | null; confirm?: ReactNode; controls?: ReactNode; only?: PartKey }) {
  const look = { ...current, company: f.company };
  const vars = folderVars(f);
  // Manches Briefpapier bringt Logo und Anschrift schon mit
  const own = !lookPaper(look, "mappe")?.complete;
  const first = f.parts[0]?.key === "beistellung";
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
  const parts = (only ? f.parts.filter((p) => p.key === only) : f.parts).map((p) => partTexts(f, p));
  const pages = parts.map((p) => (
    <DocPage key={p.key} id={partId(p.key)}>
      <Heading>{p.title}</Heading>
      {only && <p className="-mt-2 mb-4 text-xs text-neutral-600">{f.job.eventName} · {f.job.location} · {f.job.days.join(" | ")}</p>}
      {p.key !== "angebot" && <Text className="mb-4">{p.before}</Text>}
      <Part k={p.key} f={f} before={p.before} own={own} />
      <Text className="mt-6">{p.after}</Text>
      {first && p.key === "beistellung" && confirmBox}
    </DocPage>
  ));
  const t = (b: DocBlock, k: string) => (typeof b.data[k] === "string" ? fillDoc(b.data[k], vars) : "");
  const render = (b: DocBlock) => {
    switch (b.type) {
      case "inhalt": return { pages };
      case "mappenkopf": return <div className="flex items-center justify-between gap-4" data-keep>{own && <DocLogo look={look} doc="mappe" />}<div className="ml-auto text-right text-xs">Angebot A-{f.offer.number}<br />{f.offer.date}</div></div>;
      case "mappentitel":
        return (
          <div data-keep>
            {t(b, "kicker") && <p className="font-bold uppercase tracking-wide text-neutral-600">{t(b, "kicker")}</p>}
            {t(b, "title") && <h1 className="mt-1 break-words text-3xl leading-tight font-bold">{t(b, "title")}</h1>}
            {t(b, "text") && <p className="mt-2 text-sm whitespace-pre-line"><Rich>{t(b, "text")}</Rich></p>}
          </div>
        );
      case "kurztext": return f.summary && <p className="text-[15px] leading-relaxed whitespace-pre-line">{f.summary}</p>;
      case "preis": return <div className="flex items-baseline justify-between border-y-2 border-black py-2 text-lg font-bold" data-keep><span>{t(b, "title")}</span><span>{eur(folderGross(f))}</span></div>;
      case "verzeichnis":
        return (
          <div className="pt-2">
            <h2 className="text-lg font-bold">{t(b, "title")}</h2>
            <ol className="mt-2">{f.parts.map((p, i) => <li key={p.key} className="border-b border-neutral-300"><a href={`#${partId(p.key)}`} className="flex gap-3 py-2"><span className="w-5 font-bold">{i + 1}</span>{p.title}</a></li>)}</ol>
          </div>
        );
      case "portal":
        return portal && (
          <div className="text-sm" data-keep>
            <p className="whitespace-pre-line"><Rich>{t(b, "text")}</Rich> <a href={portal} className="font-bold underline">Zum Kundenportal</a></p>
            <p data-pdf-only className="mt-1 text-[10px] break-all text-neutral-600">{portal}</p>
          </div>
        );
      default: return null;
    }
  };
  return (
    <DocFrame doc="mappe" look={look} vars={vars} controls={controls}>
      {only ? pages : <DocPages blocks={f.blocks ?? MAPPE_BLOCKS} look={look} doc="mappe" vars={vars} render={render} beforeContent={first ? undefined : confirmBox} />}
    </DocFrame>
  );
}
