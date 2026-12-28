import { readContacts, roleList } from "@/lib/contacts";
import { requireArea } from "@/lib/gate";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { LED_PLACEMENTS, LED_SOURCE, ledOnSiteNeeds, type LedPlacement, type LedSource } from "@/lib/booking";
import { COST_CATS, INVOICE_STATUS, INVOICE_TYPES, RENT_STATUS, gross } from "@/lib/pricing";
import { jobCalc } from "@/lib/calc";
import { seriesPerDay } from "@/lib/funding";
import { jobFunding } from "@/lib/fundingDb";
import { ownMaterialCost } from "@/lib/costingDb";
import { loadBookingTexts } from "@/lib/bookingTextsDb";
import { FileUpload } from "@/components/FileUpload";
import { fmtSize } from "@/lib/uploadLimits";
import { PORTAL_UPLOADER, portalUploadOpen } from "@/lib/portal";
import { driverBlock, jobDrivers } from "@/lib/drivers";
import { VehicleForm } from "./VehicleForm";
import { getSettings } from "@/lib/settings";
import { crewConflicts } from "@/lib/crew";
import { jobGear } from "@/lib/gear";
import { refreshGear } from "../../gear-actions";
import { StaffPicker } from "./StaffPicker";
import { RUNDOWN_KINDS, TECH_ITEMS } from "@/lib/show";
import { copyJobNextYear, deleteCustomerFile, deleteRundownItem, disablePortal, enablePortal, importClasses, moveRundownItem, saveReport, saveRundownItem, toggleFileVisible } from "../../show-actions";
import { headers } from "next/headers";
import { jobLoad, travelInfo, vehicleConflicts } from "@/lib/logistics";
import { removeJobVehicle, setDeparture } from "../../vehicle-actions";
import { createInvoice, deleteJobCost, saveCostPrice, saveJobCost, saveStaffFee } from "../../finance-actions";
import { applyFunding } from "../../position-actions";
import { posTotal } from "@/lib/positions";
import { CONTACT_AREAS, DOC_TYPES, OFFER_STATUS, SOURCE_LABEL, STATUS_LABEL, eur, fmtDay, lineSum } from "@/lib/labels";
import {
  addChecklist, addChecklistItem, checklistToTemplate, createChecklist, deleteChecklistItem, toggleJobChecklistItem, createDocument, createOffer, printOfferFromPositions, createPlan, deleteChecklist, deleteDay, linkContacts, locationFromBooking,
  openChat, organizerFromBooking, saveDay, saveTime, deleteTime, setOwnerTeam, updateBasics,
} from "../../job-actions";
import { PinButton } from "../../Favorites";
import { TabBar } from "../../TabBar";
import { StatusBadge } from "../../StatusBadge";
import { Progress, jobSteps } from "../../Progress";
import { blockedAddons, jobRig } from "@/lib/addonFit";
import { createStaffRequests, withdrawStaffRequest, addBookingAddon, addHistoryEntry, removeBookingAddon, saveInternalNotes, setBookingPackage, setBookingStatus } from "../../actions";
import { jobCheck, loadJob, type Job } from "./data";
import { SeriesCheckCard } from "./SeriesCheckCard";
import { openItems } from "@/lib/seriesCheck";
import { Card, DayChecks, Hidden, R } from "./ui";
import { PositionsEditor } from "./PositionsEditor";
import { TemplatePanel } from "./TemplatePanel";
import { TASK_INCLUDE, TaskList } from "../../aufgaben/TaskList";
import { categoryTree } from "@/lib/articles";
import { availabilityFor, stockOverview } from "@/lib/stock";

export const dynamic = "force-dynamic";

const STAFF_LABEL = { OFFEN: "offen", ZUGESAGT: "zugesagt", ABGESAGT: "abgesagt", ZURUECKGEZOGEN: "zurückgezogen" } as const;
const STAFF_BAR = { OFFEN: "border-l-amber-500", ZUGESAGT: "border-l-emerald-500", ABGESAGT: "border-l-red-500", ZURUECKGEZOGEN: "border-l-neutral-600" } as const;
const STAFF_TEXT = { OFFEN: "text-amber-300", ZUGESAGT: "text-emerald-300", ABGESAGT: "text-red-300", ZURUECKGEZOGEN: "text-neutral-500" } as const;
const PIPELINE: BookingStatus[] = ["SCHNELLANFRAGE", "ANFRAGE", "ANGEBOT", "BESTAETIGT", "IN_PLANUNG", "GEPLANT", "DURCHGEFUEHRT", "ABGERECHNET"];

/** Nächste sinnvolle Schritte je Status: [Zielstatus oder "OFFER", Beschriftung, Hauptaktion?] */
const NEXT: Partial<Record<BookingStatus, [BookingStatus | "OFFER", string, boolean][]>> = {
  SCHNELLANFRAGE: [["ANFRAGE", "Als Anfrage übernehmen", true]],
  ANFRAGE: [["OFFER", "Angebot erstellen", true], ["BESTAETIGT", "Direkt als Auftrag anlegen", false]],
  ANGEBOT: [["BESTAETIGT", "Angebot angenommen → Auftrag", true], ["ABGESAGT", "Abgelehnt / abgesagt", false]],
  BESTAETIGT: [["IN_PLANUNG", "Bearbeitung starten", true]],
  IN_PLANUNG: [["GEPLANT", "Fertig geplant", true]],
  GEPLANT: [["DURCHGEFUEHRT", "Durchgeführt", true]],
  DURCHGEFUEHRT: [["ABGERECHNET", "Abschließen (ins Archiv)", true]],
  ABGERECHNET: [["DURCHGEFUEHRT", "Aus dem Archiv wieder öffnen", false]],
  ABGESAGT: [["ANFRAGE", "Wieder als Anfrage öffnen", false]],
};
/** Reiter im Ablauf eines Jobs. Zwei verwandte Seiten teilen sich einen Reiter und stehen darunter zur Wahl. */
const TABS: [label: string, pages: [key: string, label: string][]][] = [
  ["Veranstaltung", [["allgemein", "Eckdaten"], ["anforderungen", "Wünsche des Kunden"]]],
  ["Material", [["positionen", "Positionen"]]],
  ["Crew", [["personal", "Personal & Fahrzeuge"], ["team", "Team-Chat & Checklisten"]]],
  ["Ablauf & Pläne", [["sendung", "Sendung & Kunde"], ["plaene", "Pläne & Dokumente"]]],
  ["Finanzen", [["kalkulation", "Kalkulation & Rechnungen"]]],
  ["Verlauf", [["historie", "Wiedervorlagen & Historie"]]],
];

const fmtTime = (d: Date) => d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const b = await prisma.bookingRequest.findUnique({ where: { id: (await params).id }, select: { number: true, eventName: true } });
  return { title: b ? `#${b.number} ${b.eventName}` : "Job" };
}

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requireArea("jobs");
  const { id } = await params;
  const { tab: tabParam } = await searchParams;
  const main = TABS.find(([, pages]) => pages.some(([k]) => k === tabParam)) ?? TABS[0];
  const tab = main[1].find(([k]) => k === tabParam)?.[0] ?? main[1][0][0];
  const [b, users, teams, stock] = await Promise.all([
    loadJob(id),
    prisma.user.findMany({ where: { active: true, role: { in: ["ADMIN", "PLANUNG"] } }, orderBy: { name: "asc" } }),
    prisma.crewTeam.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    stockOverview(),
  ]);
  if (!b) notFound();
  const short = stock.shortages.get(b.id) ?? [];
  const stageIdx = PIPELINE.indexOf(b.status);
  // Nach der Veranstaltung hilft die Kontrolle nicht mehr
  const missing = ["DURCHGEFUEHRT", "ABGERECHNET", "ABGESAGT"].includes(b.status) ? [] : openItems(jobCheck(b));
  const counted = missing.filter((i) => i.kind === "ZAHL");
  const ticks = missing.length - counted.length;

  const ownerForm = (
    <form action={setOwnerTeam} className="flex flex-wrap items-end gap-2 text-sm">
      <Hidden id={b.id} />
      <label><span className="block text-xs text-neutral-500">Bearbeiter</span>
        <select key={`o${b.ownerId}`} name="ownerId" defaultValue={b.ownerId ?? ""} className="input !w-auto !py-1.5"><option value="">–</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
      </label>
      <label><span className="block text-xs text-neutral-500">Team (intern)</span>
        <select key={`t${b.teamId}`} name="teamId" defaultValue={b.teamId ?? ""} className="input !w-auto !py-1.5"><option value="">–</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </label>
      <button className="btn-ghost !py-1.5">Übernehmen</button>
    </form>
  );
  const pipeline = (
    <div className="flex flex-wrap items-center gap-1">
      {PIPELINE.map((st, i) => (
        <form key={st} action={setBookingStatus} className="flex items-center">
          <Hidden id={b.id} />
          <input type="hidden" name="status" value={st} />
          <button
            title={`Status auf „${STATUS_LABEL[st]}“ setzen`}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${b.status === st ? "bg-amber-500 text-black" : stageIdx > i ? "bg-emerald-700/40 text-emerald-200" : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700"}`}
          >
            {stageIdx > i ? "✓ " : ""}{STATUS_LABEL[st]}
          </button>
          {i < PIPELINE.length - 1 && <span className="px-0.5 text-neutral-600">›</span>}
        </form>
      ))}
      <form action={setBookingStatus} className="ml-auto">
        <Hidden id={b.id} />
        <input type="hidden" name="status" value="ABGESAGT" />
        <button className={`rounded-full px-3 py-1 text-xs ${b.status === "ABGESAGT" ? "bg-red-600 text-white" : "text-red-400 hover:bg-red-950"}`}>Abgesagt</button>
      </form>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-4 lg:py-6">
      <Link href="/backoffice" className="text-sm text-neutral-400 hover:text-white">← Alle Jobs</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold lg:text-2xl">#{b.number} {b.eventName} <StatusBadge status={b.status} /><PinButton title={`#${b.number} ${b.eventName}`} /></h1>
          <p className="text-sm text-neutral-400">
            {b.organizer} · {b.days[0] ? fmtDay(b.days[0].date) : "ohne Termin"}{b.days.length > 1 ? ` (+${b.days.length - 1})` : ""} · eingegangen {fmtTime(b.createdAt)} über {SOURCE_LABEL[b.source] ?? b.source}
          </p>
          <div className="mt-2"><Progress steps={jobSteps(b)} /></div>
        </div>
        <div className="hidden lg:block">{ownerForm}</div>
      </div>

      <div className="mt-4 hidden lg:block">{pipeline}</div>

      {NEXT[b.status] && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/60 p-2 text-sm">
          <span className="px-1 text-neutral-400">Nächster Schritt:</span>
          {NEXT[b.status]!.map(([to, label, main]) => (
            <form key={to} action={to === "OFFER" ? createOffer : setBookingStatus}>
              <Hidden id={b.id} />
              {to !== "OFFER" && <input type="hidden" name="status" value={to} />}
              <button className={main ? "btn-primary !py-1.5 text-sm" : "btn-ghost !py-1.5 text-sm"}>{label}</button>
            </form>
          ))}
        </div>
      )}

      <details className="mt-3 rounded-xl border border-neutral-800 px-3 lg:hidden">
        <summary className="cursor-pointer py-2.5 text-sm text-neutral-300">Status, Bearbeiter und Team ändern</summary>
        <div className="space-y-4 pb-3">{pipeline}{ownerForm}</div>
      </details>

      {short.length > 0 && (
        <div className="mt-3 rounded-xl border border-red-700 bg-red-950/40 p-3 text-sm">
          <Link href={`/backoffice/anfragen/${b.id}?tab=positionen`} className="font-semibold text-red-200 hover:underline">⚠ Materialengpass bei {short.length} Artikel{short.length > 1 ? "n" : ""}</Link>
          <ul className="mt-1 text-red-100">
            {short.map((x) => <li key={x.articleId}>{x.name}: {x.need} gebraucht, {x.have} {x.person ? `bei ${x.person}` : x.site ? `am Lagerort ${x.site}` : "im Bestand"} ({new Date(x.date).toLocaleDateString("de-DE", { timeZone: "UTC" })}{x.others.length ? `, auch in Job ${x.others.map((n) => `#${n}`).join(", ")}` : ""})</li>)}
          </ul>
        </div>
      )}

      {missing.length > 0 && (
        <div className={`mt-3 rounded-xl border p-3 text-sm ${counted.length ? "border-red-700 bg-red-950/40 text-red-100" : "border-neutral-700 bg-neutral-900/60 text-neutral-300"}`}>
          <Link href={`/backoffice/anfragen/${b.id}?tab=anforderungen`} className="font-semibold hover:underline">{counted.length ? "⚠ Vorgaben der Serien noch nicht erfüllt" : `Vorgaben der Serien: noch ${ticks} ${ticks === 1 ? "Punkt" : "Punkte"} abzuhaken`}</Link>
          {counted.length > 0 && (
            <ul className="mt-1">
              {counted.map((i) => <li key={i.key}>{i.series}: {i.text}</li>)}
              {ticks > 0 && <li>Außerdem noch {ticks} {ticks === 1 ? "Punkt" : "Punkte"} abzuhaken</li>}
            </ul>
          )}
        </div>
      )}

      {(b.customOffer || b.ruleHints.length > 0) && (
        <div className={`mt-4 rounded-xl border p-3 text-sm ${b.customOffer ? "border-sky-600 bg-sky-950/40" : "border-amber-700 bg-amber-950/30"}`}>
          {b.customOffer && <div className="font-semibold text-sky-300">Laut Regel: eigenes Angebot nötig</div>}
          <ul className="list-disc pl-5">{b.ruleHints.map((h) => <li key={h}>{h}</li>)}</ul>
        </div>
      )}

      {/* Tabs */}
      <TabBar label="Bereiche des Jobs" active={main[0]} sticky className="-mx-4 mt-5 px-4">
        {TABS.map(([l, pages]) => (
          <Link key={l} href={`/backoffice/anfragen/${b.id}?tab=${pages[0][0]}`} scroll={false} aria-current={main[0] === l ? "page" : undefined} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm ${main[0] === l ? "border-amber-500 font-semibold text-white" : "border-transparent text-neutral-400 hover:text-white"}`}>
            {l}
          </Link>
        ))}
      </TabBar>
      {main[1].length > 1 && (
        <div className="mt-4 flex w-fit max-w-full gap-1 rounded-lg bg-neutral-900 p-1 text-sm">
          {main[1].map(([k, l]) => (
            <Link key={k} href={`/backoffice/anfragen/${b.id}?tab=${k}`} scroll={false} aria-current={tab === k ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${tab === k ? "bg-neutral-700 font-medium text-white" : "text-neutral-400 hover:text-white"}`}>{l}</Link>
          ))}
        </div>
      )}
      <div className="mt-5">
        {tab === "allgemein" && <TabAllgemein b={b} teams={teams} />}
        {tab === "anforderungen" && <TabAnforderungen b={b} />}
        {tab === "positionen" && <TabPositionen b={b} />}
        {tab === "kalkulation" && <TabKalkulation b={b} />}
        {tab === "personal" && <TabPersonal b={b} />}
        {tab === "team" && <TabTeam b={b} />}
        {tab === "sendung" && <TabSendung b={b} />}
        {tab === "plaene" && <TabPlaene b={b} />}
        {tab === "historie" && <TabHistorie b={b} />}
      </div>
    </div>
  );
}

async function TabAllgemein({ b, teams }: { b: Job; teams: { id: string; name: string }[] }) {
  const contacts = readContacts(b.extraContacts);
  const [texts, organizers, locations, series, partners] = await Promise.all([
    loadBookingTexts(),
    prisma.organizer.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.location.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.series.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.series.findMany({ where: { bookings: { some: { bookingId: b.id } } }, orderBy: { sortOrder: "asc" }, include: { contacts: { orderBy: [{ area: "asc" }, { createdAt: "asc" }] } } }),
  ]);
  const inp = (name: string, label: string, v: string | number | null | undefined, cls = "") => (
    <label className={`block ${cls}`}><span className="mb-1 block text-xs text-neutral-400">{label}</span><input name={name} defaultValue={v ?? ""} className="input" /></label>
  );
  const perDay = seriesPerDay(b.days, b.series.map((x) => x.series.code));
  const daySeries = (key: string, codes: string[]) => (
    <span key={key + codes.join()} className="flex flex-wrap gap-x-2 text-xs">
      {series.filter((s) => s.active || codes.includes(s.code)).map((s) => <label key={s.id} className="flex items-center gap-1"><input type="checkbox" name="daySeries" value={s.code} defaultChecked={codes.includes(s.code)} className="size-3.5 accent-amber-500" />{s.code}</label>)}
    </span>
  );
  const area = (name: string, label: string, v: string | null) => (
    <label className="block"><span className="mb-1 block text-xs text-neutral-400">{label}</span><textarea name={name} defaultValue={v ?? ""} rows={2} className="input" /></label>
  );
  return (
    <div className="space-y-4">
      {b.status === "SCHNELLANFRAGE" && (
        <p className="rounded-lg border border-cyan-700 bg-cyan-950/30 p-3 text-sm">Schnellanfrage: Ergänze die fehlenden Angaben hier und unter „Wünsche des Kunden“, dann oben auf „Anfrage“ klicken.</p>
      )}
      <Card title="Team (intern, der Kunde sieht es nicht)">
        <form action={setOwnerTeam} className="flex flex-wrap items-end gap-3">
          <Hidden id={b.id} /><input type="hidden" name="ownerId" value={b.ownerId ?? ""} />
          <label className="min-w-56"><span className="mb-1 block text-xs text-neutral-400">Welches Team fährt?</span>
            <select key={`s${b.teamId}`} name="teamId" defaultValue={b.teamId ?? ""} className="input"><option value="">noch offen</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          </label>
          <button className="btn-primary !py-2 text-sm">Team übernehmen</button>
          <p className="text-xs text-neutral-400">{b.team ? <>Material von {b.team.site?.name ?? "keinem festen Lagerort"} · Stammpersonal: {b.team.members.map((m) => m.name).join(", ") || "noch keins"}</> : "Danach werden Material und Stammpersonal dieses Teams vorgeschlagen."}</p>
        </form>
      </Card>
      <TemplatePanel b={b} />
      <form action={updateBasics} key={b.id + JSON.stringify(b.extraContacts) + b.eventName + b.perspectives + "/" + b.speakers + b.series.map((x) => x.seriesId).join()} className="grid gap-4 lg:grid-cols-2">
        <Hidden id={b.id} />
        <Card title="Veranstaltung">
          <div className="grid gap-3 sm:grid-cols-2">
            {inp("eventName", "Name der VA", b.eventName, "sm:col-span-2")}
            {inp("eventLocation", "Ort / Adresse", b.eventLocation, "sm:col-span-2")}
            {inp("expectedVisitors", "Zuschauer", b.expectedVisitors)}
            {inp("classes", "Klassen", b.classes)}
            <div className="sm:col-span-2">
              <span className="mb-1 block text-xs text-neutral-400">Serien (je Tag unter „VA-Tage“)</span>
              <div className="flex flex-wrap gap-3">
                {series.map((s) => <label key={s.id} className="flex items-center gap-1.5"><input type="checkbox" name="seriesCodes" value={s.code} defaultChecked={b.series.some((x) => x.seriesId === s.id)} className="size-4 accent-amber-500" />{s.name}</label>)}
              </div>
            </div>
            {inp("otherSeries", "Andere Serie / Läufe ohne Serie", b.otherSeries, "sm:col-span-2")}
          </div>
        </Card>
        <Card title="Veranstalter & Kontakte">
          <div className="grid gap-3 sm:grid-cols-2">
            {inp("organizer", "Veranstalter", b.organizer, "sm:col-span-2")}
            {inp("contactName", "Ansprechpartner vor Ort", b.contactName)}
            {inp("contactPhone", "Telefon", b.contactPhone)}
            {inp("contactEmail", "E-Mail", b.contactEmail, "sm:col-span-2")}
          </div>
          <h4 className="mt-4 mb-1 text-sm font-semibold">Weitere Kontakte</h4>
          <p className="mb-2 text-xs text-neutral-400">Name, Telefon und E-Mail leeren, um einen Kontakt zu löschen. Das Team sieht Namen und Telefonnummern in der App.</p>
          <div className="space-y-3">
            {[...contacts, { role: "", name: "", phone: "", email: "" }].map((c, i) => (
              <div key={i} className="grid grid-cols-2 gap-2">
                <input name="ecRole" aria-label="Aufgabe" placeholder="Aufgabe, z. B. Elektriker" list="ff-contact-roles" defaultValue={c.role} className="input !py-1.5" />
                <input name="ecName" aria-label="Name" placeholder="Name" defaultValue={c.name} className="input !py-1.5" />
                <input name="ecPhone" aria-label="Telefon" placeholder="Telefon" defaultValue={c.phone} className="input !py-1.5" />
                <input name="ecEmail" aria-label="E-Mail" placeholder="E-Mail" defaultValue={c.email} className="input !py-1.5" />
              </div>
            ))}
          </div>
          <datalist id="ff-contact-roles">{roleList(texts.weitere_aufgaben).map((x) => <option key={x} value={x} />)}</datalist>
        </Card>
        <Card title="Rechnung & Finanzen">
          {!b.billingStreet && <p className="mb-3 text-xs text-amber-400">{b.organizerRef?.street ? "Keine eigene Rechnungsanschrift am Job. Es gilt die Anschrift aus den Stammdaten." : "Die Rechnungsanschrift fehlt noch."}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {inp("billingName", "Rechnungsempfänger", b.billingName, "sm:col-span-2")}
            {inp("billingStreet", "Straße und Hausnummer", b.billingStreet, "sm:col-span-2")}
            {inp("billingZip", "PLZ", b.billingZip)}
            {inp("billingCity", "Ort", b.billingCity)}
            {inp("billingCountry", "Land", b.billingCountry)}
            {inp("vatId", "Umsatzsteuer-ID", b.vatId)}
            {inp("billingContactName", "Ansprechpartner für Finanzen", b.billingContactName)}
            {inp("billingContactPhone", "Telefon", b.billingContactPhone)}
            {inp("billingContactEmail", "E-Mail für Rechnungen", b.billingContactEmail, "sm:col-span-2")}
          </div>
        </Card>
        <Card title="Organisation vor Ort">
          <div className="grid gap-3 sm:grid-cols-2">
            {area("catering", "Catering", b.catering)}
            {area("accommodation", "Übernachtung", b.accommodation)}
            {area("internet", "Internet", b.internet)}
            {area("notes", "Sonstiges", b.notes)}
          </div>
        </Card>
        <Card title="Grunddaten Setup">
          <div className="grid gap-3 sm:grid-cols-2">
            {inp("perspectives", "Perspektiven", b.perspectives)}
            {inp("speakers", "Sprecher", b.speakers)}
          </div>
          <div className="pt-3"><button className="btn-primary !py-2 text-sm">Allgemeine Angaben speichern</button></div>
        </Card>
      </form>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="VA-Tage">
          {b.days.map((d, i) => (
            <div key={d.id} className="flex flex-wrap items-center gap-2">
              <form action={saveDay} className="flex flex-wrap items-center gap-2">
                <Hidden id={b.id} />
                <input type="hidden" name="dayId" value={d.id} />
                <input name="date" type="date" defaultValue={d.date.toISOString().slice(0, 10)} className="input !w-40 !py-1" />
                <input name="startTime" type="time" defaultValue={d.startTime} className="input !w-24 !py-1" />
                <input name="endTime" type="time" defaultValue={d.endTime} className="input !w-24 !py-1" />
                {daySeries(d.id, perDay[i])}
                <button className="text-xs text-amber-400">speichern</button>
              </form>
              <form action={deleteDay}><Hidden id={b.id} /><input type="hidden" name="dayId" value={d.id} /><button className="text-xs text-red-400">×</button></form>
            </div>
          ))}
          <form action={saveDay} className="flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-2">
            <Hidden id={b.id} />
            <input name="date" type="date" className="input !w-40 !py-1" required />
            <input name="startTime" type="time" defaultValue="09:00" className="input !w-24 !py-1" />
            <input name="endTime" type="time" defaultValue="18:00" className="input !w-24 !py-1" />
            {daySeries("neu", perDay.at(-1) ?? [])}
            <button className="btn-ghost !py-1">+ Tag</button>
          </form>
          {partners.filter((x) => x.rules || x.contacts.length).map((x) => (
            <div key={x.id} className="mt-3 rounded-lg border border-neutral-800 p-2 text-sm">
              <div className="flex items-baseline justify-between gap-2"><span className="font-semibold">{x.name}</span><Link href={`/backoffice/stammdaten/serien/${x.id}`} className="text-xs text-amber-400 hover:underline">Serie öffnen</Link></div>
              {x.rules && <p className="whitespace-pre-line text-neutral-300">{x.rules}</p>}
              {x.contacts.map((k) => <div key={k.id} className="mt-1 text-xs text-neutral-400">{CONTACT_AREAS[k.area] ?? k.area}: {[k.name, k.phone, k.email].filter(Boolean).join(" · ")}</div>)}
            </div>
          ))}
        </Card>
        <Card title="Zeiten für das Team">
          <p className="mb-2 text-xs text-neutral-400">Treffpunkt, Abfahrt, Aufbau, Start, Abbau … Erscheinen in der Team-App und im Kalender-Abo der zugesagten Leute.</p>
          {b.times.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-2 py-0.5">
              <form action={saveTime} className="flex flex-wrap items-center gap-2">
                <Hidden id={b.id} /><input type="hidden" name="timeId" value={t.id} />
                <input name="label" defaultValue={t.label} list="ff-time-labels" className="input !w-32 !py-1" />
                <input name="date" type="date" defaultValue={t.date.toISOString().slice(0, 10)} className="input !w-40 !py-1" />
                <input name="time" type="time" defaultValue={t.time} className="input !w-24 !py-1" />
                <input name="endTime" type="time" defaultValue={t.endTime ?? ""} className="input !w-24 !py-1" />
                <input name="note" defaultValue={t.note ?? ""} placeholder="Notiz" className="input !w-36 !py-1" />
                <button className="text-xs text-amber-400">speichern</button>
              </form>
              <form action={deleteTime}><Hidden id={b.id} /><input type="hidden" name="timeId" value={t.id} /><button className="text-xs text-red-400">×</button></form>
            </div>
          ))}
          <form action={saveTime} className="mt-1 flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-2">
            <Hidden id={b.id} />
            <input name="label" placeholder="z. B. Aufbau" list="ff-time-labels" className="input !w-32 !py-1" required />
            <input name="date" type="date" defaultValue={b.days[0]?.date.toISOString().slice(0, 10)} className="input !w-40 !py-1" required />
            <input name="time" type="time" className="input !w-24 !py-1" required />
            <input name="endTime" type="time" className="input !w-24 !py-1" title="Ende (optional)" />
            <input name="note" placeholder="Notiz" className="input !w-36 !py-1" />
            <button className="btn-ghost !py-1">+ Zeit</button>
          </form>
          <datalist id="ff-time-labels">{["Treffpunkt Lager", "Abfahrt", "Ankunft", "Aufbau", "Soundcheck", "Start Stream", "Ende", "Abbau"].map((x) => <option key={x} value={x} />)}</datalist>
        </Card>
        <Card title="Stammdaten-Zuordnung">
          <form action={linkContacts} className="grid gap-2">
            <Hidden id={b.id} />
            <select key={`o${b.organizerId}`} name="organizerId" defaultValue={b.organizerId ?? ""} className="input">
              <option value="">Veranstalter aus Stammdaten zuordnen …</option>
              {organizers.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <select key={`l${b.locationId}`} name="locationId" defaultValue={b.locationId ?? ""} className="input">
              <option value="">Location aus Stammdaten zuordnen …</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}{l.city ? `, ${l.city}` : ""}</option>)}
            </select>
            <button className="btn-ghost">Zuordnung speichern</button>
          </form>
          <div className="mt-2 flex flex-wrap gap-3 text-xs">
            {!b.organizerId && <form action={organizerFromBooking}><Hidden id={b.id} /><button className="text-amber-400 hover:underline">Veranstalter als neuen Stammdatensatz anlegen</button></form>}
            {!b.locationId && <form action={locationFromBooking}><Hidden id={b.id} /><button className="text-amber-400 hover:underline">Ort als neue Location anlegen</button></form>}
          </div>
        </Card>
        <Card title="Interne Notizen">
          <form action={saveInternalNotes} className="space-y-2">
            <Hidden id={b.id} />
            <textarea key={b.internalNotes ?? ""} name="internalNotes" rows={4} defaultValue={b.internalNotes ?? ""} className="input" placeholder="Nur intern sichtbar" />
            <button className="btn-ghost">Notizen speichern</button>
          </form>
        </Card>
      </div>
    </div>
  );
}

async function TabAnforderungen({ b }: { b: Job }) {
  const [packages, categories, playouts, texts, ledSize] = await Promise.all([
    prisma.package.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.addonCategory.findMany({ orderBy: { sortOrder: "asc" }, include: { addons: { where: { active: true }, orderBy: { sortOrder: "asc" } } } }),
    prisma.ledPlayoutOption.findMany(),
    loadBookingTexts(),
    b.ledWall ? prisma.ledSize.findUnique({ where: { label: b.ledWall.size } }) : null,
  ]);
  const rig = jobRig(b);
  const blocked = blockedAddons(b.package, rig);
  const unfit = (addonId: string) => (rig?.excludedAddons.some((e) => e.addonId === addonId) ? `nicht mit ${rig.name}` : `nicht mit Paket ${b.package?.name}`);
  const answers = (Array.isArray(b.customAnswers) ? b.customAnswers : []) as { label: string; answer: string }[];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SeriesCheckCard bookingId={b.id} items={jobCheck(b)} />
      <Card title="Grundsetup & Paket">
        <R k="Perspektiven" v={b.perspectives} />
        <R k="Sprecher" v={b.speakers} />
        <R k="LED-Bespielung" v={b.ledPlayout ? (playouts.find((o) => o.code === b.ledPlayout)?.name ?? b.ledPlayout) : null} />
        <R k="LED-Wand" v={b.ledWallSource ? (LED_SOURCE[b.ledWallSource as LedSource] ?? b.ledWallSource) : null} />
        <R k="Im Paket" v={b.package?.includedAddons.filter((i) => !blocked.has(i.addonId)).map((i) => i.addon.name).join(", ") || "–"} />
        <form action={setBookingPackage} className="mt-3 flex gap-2">
          <Hidden id={b.id} />
          <select key={b.packageId ?? "none"} name="packageId" defaultValue={b.packageId ?? ""} className="input">
            <option value="">kein Paket / individuell</option>
            {packages.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.priceCategory}){p.active ? "" : " – inaktiv"}</option>)}
          </select>
          <button className="btn-ghost whitespace-nowrap">Paket ändern</button>
        </form>
      </Card>
      <Card title="Antworten aus der Anfrage">
        {answers.length === 0 && <p className="text-neutral-500">Keine eigenen Fragen beantwortet.</p>}
        {answers.map((a) => <R key={a.label} k={a.label} v={a.answer} />)}
      </Card>
      <Card title="Gebuchte Add-ons (je Tag)">
        {b.addons.length === 0 && <p className="text-neutral-500">Keine</p>}
        <div className="space-y-3">
          {b.addons.map((a) => (
            <div key={a.id} className="rounded-lg border border-neutral-800 p-2">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium">{a.addon.name} <span className="text-xs font-normal text-neutral-500">{a.addon.category.name}</span></span>
                <form action={removeBookingAddon}><input type="hidden" name="bookingAddonId" value={a.id} /><button className="text-xs text-red-400 hover:underline">entfernen</button></form>
              </div>
              {blocked.has(a.addonId) && <p className="mt-1 text-xs text-red-400">Achtung: {unfit(a.addonId)} möglich. Bitte entfernen oder das Paket ändern.</p>}
              <form action={addBookingAddon} className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <Hidden id={b.id} />
                <input type="hidden" name="addonId" value={a.addonId} />
                <DayChecks b={b} selected={new Set(a.days.map((d) => d.dayId))} />
                <button className="text-xs text-amber-400 hover:underline">Tage speichern</button>
              </form>
            </div>
          ))}
        </div>
        <form action={addBookingAddon} className="mt-4 space-y-2 border-t border-neutral-800 pt-3">
          <Hidden id={b.id} />
          <select name="addonId" className="input" defaultValue="">
            <option value="" disabled>Add-on hinzufügen …</option>
            {categories.map((c) => <optgroup key={c.id} label={c.name}>{c.addons.map((a) => <option key={a.id} value={a.id} disabled={blocked.has(a.id)}>{a.name}{blocked.has(a.id) ? ` (${unfit(a.id)})` : ""}</option>)}</optgroup>)}
          </select>
          <DayChecks b={b} selected={new Set(b.days.map((d) => d.id))} />
          <button className="btn-ghost">Hinzufügen</button>
        </form>
      </Card>
      {b.ledWall && (
        <Card title="LED-Wand (von uns geliefert)">
          <R k="Anzahl / Größe" v={`${b.ledWall.count} × ${b.ledWall.size}`} />
          <R k="Platzierung" v={b.ledWall.placements.map((p) => LED_PLACEMENTS[p as LedPlacement] ?? p).join(", ")} />
          <R k="Vorrichtung" v={b.ledWall.hasMount ? b.ledWall.mountInfo || "Ja" : "Nein"} />
          {b.ledWall.mountTerms && <details className="mt-2 text-sm"><summary className="cursor-pointer text-emerald-400">Hinweis zum eigenen Ständerwerk vom Kunden bestätigt</summary><p className="mt-1 whitespace-pre-line text-neutral-400">{b.ledWall.mountTerms}</p></details>}
          <ul className="mt-2 list-disc pl-5 text-neutral-400">{ledOnSiteNeeds(b.ledWall, texts, ledSize).map((n) => <li key={n}>{n}</li>)}</ul>
        </Card>
      )}
    </div>
  );
}

async function TabPositionen({ b }: { b: Job }) {
  const [positions, tree, articles, { level, user }, { levels: _levels, ...avail }, settings, scans] = await Promise.all([
    prisma.jobPosition.findMany({ where: { bookingId: b.id }, orderBy: { sortOrder: "asc" } }),
    categoryTree(),
    prisma.article.findMany({ where: { active: true }, orderBy: [{ number: "asc" }, { name: "asc" }], select: { id: true, number: true, name: true, categoryId: true, rentalPrice: true, unit: true, quantity: true, internalName: true, isBundle: true, bundleFixed: true, placeholder: true, standsForId: true, crewPositionId: true } }),
    requireArea("jobs"),
    availabilityFor(b.id),
    getSettings(),
    prisma.scanEvent.count({ where: { bookingId: b.id } }),
  ]);
  void _levels;
  const bringers = Object.fromEntries(b.staff.map((r) => [r.id, r.user.name]));
  return (
    <div className="space-y-4">
      <PositionsEditor
        bringers={bringers}
        key={b.teamId ?? "ohne"}
        packing={scans > 0}
        bookingId={b.id}
        initial={positions}
        cats={tree.flat.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId }))}
        articles={articles}
        readOnly={level === "VIEW"}
        avail={avail}
        discountLimit={user.role === "ADMIN" ? null : parseFloat(settings.rabatt_freigabe) || null}
      />
      <DocPanel b={b} />
    </div>
  );
}

/** Unten auf der Positionen-Seite: alle Standarddokumente aus dem aktuellen Stand erstellen und drucken. */
function DocPanel({ b }: { b: Job }) {
  const draft = b.offers.find((o) => o.status === "ENTWURF");
  const docBtn = (t: string, icon: string) => (
    <form key={t} action={createDocument}>
      <Hidden id={b.id} /><input type="hidden" name="type" value={t} />
      <button className="btn-ghost !py-1.5 text-sm">{icon} {DOC_TYPES[t]}</button>
    </form>
  );
  return (
    <Card title="Dokumente erstellen und drucken">
      <p className="mb-3 text-xs text-neutral-400">Aus dem aktuellen Stand der Positionen. Positionen ohne Haken bei „Druck“ bleiben intern, Anlagenmaterial wird nur mit der Mehrmenge berechnet. Auf jedem Dokument lässt sich der Projektkopf ein- und ausblenden.</p>
      <form action={createOffer} className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-700/60 bg-amber-500/5 p-2">
        <Hidden id={b.id} />
        {draft && <input type="hidden" name="offerId" value={draft.id} />}
        <span className="mr-1 text-sm font-semibold">Angebot</span>
        <button formAction={printOfferFromPositions} className="btn-primary !py-1.5">🖨 Angebot drucken</button>
        <button className="btn-ghost !py-1.5">{draft ? `Entwurf A-${draft.number} aktualisieren` : "＋ Angebot anlegen"}</button>
        <label className="flex items-center gap-1.5 text-xs text-neutral-300" title="Artikel ohne Preis und Anlagenmaterial als „inklusive“ mit aufs Angebot"><input type="checkbox" name="zero" className="size-4 accent-amber-500" />auch Positionen ohne Preis</label>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {docBtn("ANFRAGE", "📝")}
        {docBtn("AUFTRAGSBESTAETIGUNG", "✅")}
        {docBtn("LIEFERSCHEIN", "🚚")}
        {docBtn("PACKLISTE", "📦")}
        <Link href={`/backoffice/anfragen/${b.id}/material`} className="btn-ghost !py-1.5 text-sm">📋 Packliste (live, abhaken)</Link>
        <Link href={`/backoffice/anfragen/${b.id}/scan`} className="btn-ghost !py-1.5 text-sm">📷 Packen / Rückgabe scannen</Link>
      </div>
      <InvoiceForm b={b} />
      {(b.offers.length > 0 || b.documents.length > 0) && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-800 pt-3">
          {b.offers.map((o) => (
            <Link key={o.id} href={`/backoffice/angebote/${o.id}/druck`} target="_blank" className="rounded-full border border-neutral-700 px-3 py-1 text-xs hover:border-amber-500">
              Angebot A-{o.number} · {eur(o.items.reduce((n, i) => n + lineSum(i), 0))} · {OFFER_STATUS[o.status]}
            </Link>
          ))}
          {b.documents.map((d) => (
            <Link key={d.id} href={`/backoffice/dokumente/${d.id}`} target="_blank" className="rounded-full border border-neutral-700 px-3 py-1 text-xs hover:border-amber-500">
              {DOC_TYPES[d.type] ?? d.type} {d.type === "RECHNUNG" ? "R" : "D"}-{d.number} · {d.createdAt.toLocaleDateString("de-DE")}
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}

async function TabPersonal({ b }: { b: Job }) {
  const [people, positions, conflicts, gear, slots] = await Promise.all([
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { positions: true } }),
    prisma.position.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    crewConflicts(b.id),
    jobGear(b.id),
    prisma.jobPosition.findMany({ where: { bookingId: b.id, article: { crewPositionId: { not: null } } }, select: { name: true, quantity: true, children: { where: { staffRequestId: { not: null } }, select: { staffRequestId: true } } } }),
  ]);
  const openSlots = slots.map((x) => ({ name: x.name, n: x.quantity - new Set(x.children.map((c) => c.staffRequestId)).size })).filter((x) => x.n > 0);
  const teamIds = new Set(b.team?.members.map((m) => m.id) ?? []);
  const asked = new Set(b.staff.filter((x) => x.status === "OFFEN" || x.status === "ZUGESAGT").map((x) => x.userId));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Angefragtes Personal">
        {openSlots.length > 0 && <p className="mb-2 rounded-lg border border-amber-700 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">Noch zu besetzen: {openSlots.map((x) => `${x.n.toLocaleString("de-DE")}× ${x.name}`).join(", ")}</p>}
        {b.staff.length === 0 && <p className="text-neutral-500">Noch niemand angefragt.</p>}
        <div className="space-y-2">
          {b.staff.map((r) => (
            <div key={r.id} className={`rounded-lg border-l-4 bg-neutral-900/50 p-2 ${STAFF_BAR[r.status]}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium">{r.user.name} <span className="text-neutral-400">· {r.task}</span></div>
                  <div className="text-xs text-neutral-500">{r.days.map((d) => d.day).sort((x, y) => +x.date - +y.date).map((d) => fmtDay(d.date)).join(", ")}</div>
                  {r.responseNote && <div className="mt-1 text-xs text-neutral-300">„{r.responseNote}“</div>}
                  <GearNote r={r} gear={gear.get(r.id)} />
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-xs font-semibold ${STAFF_TEXT[r.status]}`}>{STAFF_LABEL[r.status]}</span>
                  {(r.status === "OFFEN" || r.status === "ZUGESAGT") && (
                    <form action={withdrawStaffRequest}><input type="hidden" name="staffRequestId" value={r.id} /><button className="text-xs text-red-400 hover:underline">zurückziehen</button></form>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Personal anfragen">
        <form action={createStaffRequests} className="space-y-2">
          <Hidden id={b.id} />
          <input name="task" list="positions" className="input" placeholder="Aufgabe, z. B. Kamera K1 (leer = Position der Person)" />
          <datalist id="positions">{positions.map((p) => <option key={p.id} value={p.name} />)}</datalist>
          <StaffPicker
            key={`${b.teamId}/${b.staff.length}`}
            team={b.team?.name ?? null}
            people={people.map((u) => ({ id: u.id, name: u.name, positions: u.positions.map((p) => p.name).join(", "), core: teamIds.has(u.id), asked: asked.has(u.id), conflicts: conflicts.get(u.id) ?? [] }))}
          />
          <DayChecks b={b} selected={new Set(b.days.map((d) => d.id))} />
          <input name="message" className="input" placeholder="Nachricht (optional)" />
          <button className="btn-ghost">Anfrage an Team senden</button>
          <Link href="/backoffice/personal/planer" className="ml-3 text-xs text-amber-400">Crew-Planer öffnen</Link>
        </form>
      </Card>
      <LogisticsCard b={b} />
    </div>
  );
}

/** Was die angefragte Person mitbringt, und ob das Material schon im Job steht. */
function GearNote({ r, gear }: { r: Job["staff"][number]; gear?: { items: string[]; inJob: string[]; stale: boolean } }) {
  if (!gear) return null;
  const list = r.status === "ZUGESAGT" && gear.inJob.length ? gear.inJob : gear.items;
  return (
    <div className="mt-1 text-xs">
      {list.length === 0 ? (
        <span className="text-amber-300">Für diese Aufgabe liegt laut <Link href={`/backoffice/personal/${r.userId}#material`} className="underline">Personalakte</Link> kein Material bei {r.user.name}.</span>
      ) : (
        <span className="text-emerald-300">{r.status !== "ZUGESAGT" ? "Bringt nach der Zusage mit" : gear.inJob.length ? "Bringt mit" : "Liegt bei der Person, steht aber nicht im Job"}: {list.join(", ")}</span>
      )}
      {gear.stale && (
        <form action={refreshGear} className="mt-1 text-amber-300">
          <input type="hidden" name="staffRequestId" value={r.id} />
          {gear.inJob.length > 0 && <>Die Personalakte nennt inzwischen: {gear.items.join(", ") || "nichts"}. </>}<button className="py-1 font-semibold underline">In den Job übernehmen</button>
        </form>
      )}
    </div>
  );
}

async function LogisticsCard({ b }: { b: Job }) {
  const [vehicles, assigned, load, travel, conflicts, drivers] = await Promise.all([
    prisma.vehicle.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { license: true } }),
    prisma.jobVehicle.findMany({ where: { bookingId: b.id }, include: { vehicle: { include: { license: true } }, driver: { select: { name: true } } } }),
    jobLoad(b.id),
    travelInfo(b.id),
    vehicleConflicts(b.id),
    jobDrivers(b.id),
  ]);
  const cap = assigned.reduce((n, a) => ({ kg: n.kg + (a.vehicle.payloadKg ?? 0), m3: n.m3 + (a.vehicle.volumeM3 ?? 0) }), { kg: 0, m3: 0 });
  const driverWarning = (id: string, license?: string) => { const d = drivers.find((x) => x.id === id); return d ? driverBlock(d, license) : "nicht mehr aktiv"; };
  const f = (x: number, d = 0) => x.toLocaleString("de-DE", { maximumFractionDigits: d });
  const over = assigned.length > 0 && ((cap.kg > 0 && load.weight > cap.kg) || (cap.m3 > 0 && load.volume > cap.m3));
  return (
    <div className="lg:col-span-2"><Card title="Fahrzeuge & Logistik">
      <div className="grid gap-3 text-sm sm:grid-cols-3">
        <div><div className="text-xs text-neutral-400">Ladung laut Packliste</div>{f(load.weight)} kg · {f(load.volume, 1)} m³{load.missing > 0 && <div className="text-xs text-amber-400">{load.missing} Artikel ohne Gewicht</div>}</div>
        <div><div className="text-xs text-neutral-400">Kapazität eingeplant</div><span className={over ? "font-semibold text-red-400" : ""}>{f(cap.kg)} kg · {f(cap.m3, 1)} m³{over && " ⚠ reicht nicht"}</span></div>
        <div>
          <div className="text-xs text-neutral-400">Fahrt Lager → VA-Ort</div>
          {travel.km != null ? <>ca. {travel.km} km · {Math.floor(travel.minutes! / 60)}:{String(travel.minutes! % 60).padStart(2, "0")} h</> : <span className="text-neutral-500">Ort noch nicht gefunden</span>}
          {travel.km != null && (
            <form action={setDeparture} className="mt-1"><Hidden id={b.id} /><button className="text-xs text-amber-400 underline">Abfahrtszeit eintragen & Team benachrichtigen</button></form>
          )}
        </div>
      </div>
      <div className="mt-3 space-y-1">
        {assigned.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-800 px-3 py-1.5 text-sm">
            <span className="font-medium">🚐 {a.vehicle.name}</span>
            <span className="text-xs text-neutral-500">{a.vehicle.plate} · {a.vehicle.payloadKg ?? "?"} kg · {a.vehicle.volumeM3 ?? "?"} m³</span>
            {a.driver && <span className="text-xs">Fahrer: {a.driver.name}</span>}
            {a.driver && driverWarning(a.driverId!, a.vehicle.license?.name) && <span className="text-xs text-red-400">⚠ {driverWarning(a.driverId!, a.vehicle.license?.name)}</span>}
            {conflicts.has(a.vehicleId) && <span className="text-xs text-red-400">⚠ auch bei {conflicts.get(a.vehicleId)!.join(", ")}</span>}
            <form action={removeJobVehicle} className="ml-auto"><Hidden id={b.id} /><input type="hidden" name="jobVehicleId" value={a.id} /><button className="text-xs text-red-400">entfernen</button></form>
          </div>
        ))}
      </div>
      {vehicles.length === 0 ? (
        <p className="mt-2 text-xs text-neutral-500">Noch keine Fahrzeuge. <Link href="/backoffice/fahrzeuge" className="text-amber-400">Fahrzeuge anlegen</Link></p>
      ) : (
        <VehicleForm
          bookingId={b.id}
          vehicles={vehicles.map((v) => ({
            id: v.id,
            label: v.name + (conflicts.has(v.id) ? " ⚠ belegt" : ""),
            license: v.license?.name ?? null,
            drivers: drivers.map((d) => ({ id: d.id, name: d.name, status: d.status, blocked: driverBlock(d, v.license?.name), conflict: d.conflicts[0] ?? null })),
          }))}
        />
      )}
    </Card></div>
  );
}

async function TabTeam({ b }: { b: Job }) {
  const templates = await prisma.checklistTemplate.findMany({ where: { active: true }, orderBy: [{ favorite: "desc" }, { sortOrder: "asc" }, { name: "asc" }] });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Kamerateam (intern)">
        {b.team ? (
          <>
            <R k="Team" v={<span className="flex items-center gap-2"><span className="inline-block size-3 rounded-full" style={{ background: b.team.color }} />{b.team.name}</span>} />
            <R k="Lagerort" v={b.team.site?.name ?? b.team.base} />
            <R k="Stammpersonal" v={b.team.members.map((m) => m.name).join(", ")} />
          </>
        ) : <p className="text-neutral-500">Noch kein Team zugeordnet. Oben rechts auswählen.</p>}
        <form action={openChat} className="pt-3"><Hidden id={b.id} /><button className="btn-ghost">Team-Chat {b.chat ? `öffnen (${b.chat._count.messages})` : "eröffnen"}</button></form>
      </Card>
      <Card title="Checklisten dieses Jobs">
        {b.checklists.map((c) => (
          <details key={c.id} className="rounded-lg border border-neutral-800 p-2">
            <summary className="flex cursor-pointer items-center justify-between gap-2">
              <span>{c.userId && <span title="persönliche Checkliste aus Positions-Vorlage">👤 </span>}{c.name}{c.userId && <span className="text-xs text-neutral-500"> · {b.staff.find((s) => s.userId === c.userId)?.user.name ?? "persönlich"}</span>} <span className="text-neutral-500">{c.items.filter((i) => i.done).length}/{c.items.length} erledigt</span></span>
            </summary>
            <ul className="mt-2 space-y-0.5 text-sm">
              {c.items.map((i) => (
                <li key={i.id} className="group flex items-center gap-2">
                  <form action={toggleJobChecklistItem}><Hidden id={b.id} /><input type="hidden" name="itemId" value={i.id} /><button className={`flex size-5 items-center justify-center rounded border text-xs ${i.done ? "border-emerald-600 bg-emerald-600/30 text-emerald-200" : "border-neutral-600"}`} title={i.done ? "wieder öffnen" : "abhaken"}>{i.done ? "✓" : ""}</button></form>
                  <span className={`flex-1 ${i.done ? "text-neutral-500 line-through" : ""}`}>{i.text}{i.doneBy && <span className="ml-1 text-xs text-neutral-500">({i.doneBy})</span>}</span>
                  <form action={deleteChecklistItem} className="opacity-0 group-hover:opacity-100"><Hidden id={b.id} /><input type="hidden" name="itemId" value={i.id} /><button className="text-xs text-red-400" title="Punkt entfernen">✕</button></form>
                </li>
              ))}
            </ul>
            <form action={addChecklistItem} className="mt-2 flex gap-2"><Hidden id={b.id} /><input type="hidden" name="checklistId" value={c.id} /><input name="text" placeholder="Punkt hinzufügen (nur für diesen Job)" className="input !py-1 text-sm" /><button className="btn-ghost !py-1 text-sm">＋</button></form>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <form action={checklistToTemplate} className="flex items-center gap-2"><Hidden id={b.id} /><input type="hidden" name="checklistId" value={c.id} /><label className="flex items-center gap-1"><input type="checkbox" name="favorite" className="size-3.5 accent-amber-500" />★</label><button className="text-amber-400">Als globale Vorlage speichern</button></form>
              <form action={deleteChecklist}><Hidden id={b.id} /><input type="hidden" name="checklistId" value={c.id} /><button className="text-red-400">Checkliste entfernen</button></form>
            </div>
          </details>
        ))}
        {b.checklists.length === 0 && <p className="text-neutral-500">Noch keine. Das Team hakt sie in der App ab.</p>}
        <form action={addChecklist} className="mt-3 flex gap-2">
          <Hidden id={b.id} />
          <select name="templateId" className="input">{templates.map((t) => <option key={t.id} value={t.id}>{t.favorite ? "★ " : ""}{t.name} ({t.items.length})</option>)}</select>
          <button className="btn-ghost whitespace-nowrap" disabled={!templates.length}>Vorlage hinzufügen</button>
        </form>
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-amber-400">＋ Eigene Checkliste nur für diesen Job</summary>
          <form action={createChecklist} className="mt-2 space-y-2">
            <Hidden id={b.id} />
            <input name="name" placeholder="Name, z. B. Sonderaufbau Tribüne" className="input" required />
            <textarea name="items" rows={4} placeholder={"Punkte, einer pro Zeile"} className="input" />
            <button className="btn-ghost">Anlegen</button>
          </form>
        </details>
      </Card>
    </div>
  );
}

async function TabPlaene({ b }: { b: Job }) {
  const [templates, suppliers] = await Promise.all([
    prisma.plan.findMany({ where: { bookingId: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={`Pläne für ${b.eventName}`}>
        {b.plans.length === 0 && <p className="text-neutral-500">Noch kein Plan.</p>}
        {b.plans.map((p) => (
          <Link key={p.id} href={`/backoffice/plaene/${p.id}`} className="flex justify-between rounded-lg border border-neutral-800 px-3 py-2 hover:border-amber-500">
            <span>🗺️ {p.name}</span><span className="text-xs text-neutral-500">geändert {p.updatedAt.toLocaleDateString("de-DE")}</span>
          </Link>
        ))}
        <form action={createPlan} className="mt-3 flex flex-wrap gap-2">
          <Hidden id={b.id} />
          <select name="templateId" className="input !w-auto flex-1">
            <option value="">Leerer Plan</option>
            {templates.map((t) => <option key={t.id} value={t.id}>Vorlage: {t.name}</option>)}
          </select>
          <button className="btn-ghost">+ Plan anlegen</button>
        </form>
      </Card>
      <Card title="Dokumente">
        {b.offers.map((o) => (
          <Link key={o.id} href={`/backoffice/angebote/${o.id}/druck`} target="_blank" className="flex justify-between rounded-lg border border-neutral-800 px-3 py-2 hover:border-amber-500">
            <span>📄 Angebot A-{o.number}</span><span className="text-xs text-neutral-500">{OFFER_STATUS[o.status]}</span>
          </Link>
        ))}
        {b.offers.map((o) => (
          <Link key={`m${o.id}`} href={`/backoffice/angebote/${o.id}/mappe`} className="flex justify-between rounded-lg border border-neutral-800 px-3 py-2 hover:border-amber-500">
            <span>📁 Auftraggebermappe zu A-{o.number}</span>
          </Link>
        ))}
        {b.documents.map((d) => (
          <Link key={d.id} href={`/backoffice/dokumente/${d.id}`} target="_blank" className="flex justify-between rounded-lg border border-neutral-800 px-3 py-2 hover:border-amber-500">
            <span>📄 {DOC_TYPES[d.type] ?? d.type} D-{d.number}</span><span className="text-xs text-neutral-500">{d.createdAt.toLocaleDateString("de-DE")} · {d.createdBy}</span>
          </Link>
        ))}
        {b.materials.length > 0 && (
          <Link href={`/backoffice/anfragen/${b.id}/material`} className="flex justify-between rounded-lg border border-neutral-800 px-3 py-2 hover:border-amber-500"><span>📦 Packliste (aktuell)</span></Link>
        )}
        {b.offers.length + b.documents.length === 0 && b.materials.length === 0 && <p className="text-neutral-500">Noch keine Dokumente.</p>}
        <div className="mt-4 border-t border-neutral-800 pt-3">
          <p className="mb-2 text-xs text-neutral-400">Neues Dokument aus dem aktuellen Stand der Positionen. Der Inhalt wird beim Erstellen eingefroren.</p>
          <div className="flex flex-wrap gap-2">
            {(["ANFRAGE", "AUFTRAGSBESTAETIGUNG", "LIEFERSCHEIN", "PACKLISTE", "RECHNUNG"] as const).map((t) => (
              <form key={t} action={createDocument}>
                <Hidden id={b.id} /><input type="hidden" name="type" value={t} />
                <button className="btn-ghost !py-1.5 text-sm">＋ {DOC_TYPES[t]}</button>
              </form>
            ))}
          </div>
          <form action={createDocument} className="mt-2 flex flex-wrap gap-2">
            <Hidden id={b.id} /><input type="hidden" name="type" value="ZUMIETANFRAGE" />
            <select name="supplierId" className="input !w-auto flex-1">
              <option value="">Lieferant wählen …</option>
              {suppliers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <button className="btn-ghost !py-1.5 text-sm">＋ Zumietanfrage</button>
          </form>
          {suppliers.length === 0 && <p className="mt-1 text-xs text-neutral-500">Noch keine Lieferanten. <Link href="/backoffice/daten/lieferanten" className="text-amber-400">Lieferanten anlegen</Link></p>}
        </div>
      </Card>
    </div>
  );
}

async function TabHistorie({ b }: { b: Job }) {
  const [tasks, mails] = await Promise.all([
    prisma.task.findMany({ where: { bookingId: b.id }, include: TASK_INCLUDE, orderBy: [{ done: "asc" }, { dueAt: "asc" }] }),
    prisma.mailLog.findMany({ where: { bookingId: b.id }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  return (
    <div className="space-y-4">
    <section className="rounded-xl border border-neutral-800 p-4">
      <h2 className="mb-2 font-semibold">Wiedervorlagen</h2>
      <TaskList tasks={tasks} bookingId={b.id} />
    </section>
    {mails.length > 0 && (
      <section className="rounded-xl border border-neutral-800 p-4">
        <h2 className="mb-2 font-semibold">Gesendete E-Mails</h2>
        <ul className="space-y-1 text-sm">{mails.map((m) => (
          <li key={m.id} className="grid grid-cols-[130px_1fr_auto] gap-2 border-t border-neutral-900 pt-1">
            <span className="text-neutral-500">{fmtTime(m.createdAt)}</span>
            <details><summary className="cursor-pointer">{m.subject} <span className="text-neutral-500">→ {m.to}{m.attachment ? ` · 📎 ${m.attachment}` : ""}</span></summary><pre className="mt-1 whitespace-pre-wrap font-sans text-xs text-neutral-400">{m.body}</pre></details>
            <span className={m.status === "GESENDET" ? "text-emerald-400" : "text-red-400"} title={m.error ?? ""}>{m.status === "GESENDET" ? "gesendet" : "Fehler"}</span>
          </li>
        ))}</ul>
      </section>
    )}
    <section className="rounded-xl border border-neutral-800 p-4">
      <form action={addHistoryEntry} className="mb-4 flex gap-2">
        <Hidden id={b.id} />
        <input key={b.events.length} name="text" className="input" placeholder="Eintrag hinzufügen, z. B. „Telefonat mit Veranstalter: Strom vor Ort geklärt“" />
        <button className="btn-ghost whitespace-nowrap">Eintragen</button>
      </form>
      <ol className="space-y-2 text-sm">
        {b.events.map((e) => (
          <li key={e.id} className="grid grid-cols-[130px_120px_1fr] gap-2 border-t border-neutral-900 pt-2">
            <span className="text-neutral-500">{fmtTime(e.createdAt)}</span>
            <span className="text-neutral-400">{e.actor}</span>
            <span>{e.text}</span>
          </li>
        ))}
        {b.events.length === 0 && <li className="text-neutral-500">Noch keine Einträge</li>}
      </ol>
    </section>
    </div>
  );
}

async function InvoiceForm({ b }: { b: Job }) {
  const invoices = await prisma.invoice.findMany({ where: { bookingId: b.id }, orderBy: { number: "asc" } });
  const billable = invoices.filter((i) => i.type !== "GUTSCHRIFT" && i.status !== "STORNIERT");
  return (
    <div className="mt-3 space-y-2 rounded-lg border border-emerald-800/60 bg-emerald-500/5 p-2">
      <form action={createInvoice} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="bookingId" value={b.id} />
        <span className="mr-1 text-sm font-semibold">💶 Rechnung</span>
        <select name="type" className="input !w-auto !py-1.5" defaultValue={invoices.some((i) => i.type === "ANZAHLUNG") ? "SCHLUSS" : "RECHNUNG"}>
          <option value="RECHNUNG">Rechnung (komplett)</option>
          <option value="ANZAHLUNG">Anzahlung</option>
          <option value="SCHLUSS">Schlussrechnung (abzgl. Anzahlungen)</option>
        </select>
        <label className="flex items-center gap-1 text-xs">Anzahlung<input name="percent" type="number" defaultValue={30} min={1} max={100} className="input !w-16 !py-1" />%</label>
        <button className="btn-ghost !py-1.5 text-sm">Erstellen</button>
      </form>
      {billable.length > 0 && (
        <form action={createInvoice} className="flex flex-wrap items-center gap-2 text-sm">
          <input type="hidden" name="bookingId" value={b.id} />
          <input type="hidden" name="type" value="GUTSCHRIFT" />
          <span className="text-xs text-neutral-400">Gutschrift zu</span>
          <select name="refId" className="input !w-auto !py-1">{billable.map((i) => <option key={i.id} value={i.id}>R-{i.number} ({eur(i.net)})</option>)}</select>
          <input name="amount" placeholder="Betrag netto (leer = voll)" className="input !w-48 !py-1" />
          <input name="note" placeholder="Grund" className="input !w-40 !py-1" />
          <button className="btn-ghost !py-1 text-sm">Gutschrift</button>
        </form>
      )}
      {invoices.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {invoices.map((i) => (
            <Link key={i.id} href={`/backoffice/rechnungen/${i.id}`} className={`rounded-full border px-3 py-1 text-xs hover:border-amber-500 ${i.status === "STORNIERT" ? "border-neutral-800 text-neutral-600 line-through" : i.status === "BEZAHLT" ? "border-emerald-700" : "border-neutral-700"}`}>
              R-{i.number} · {INVOICE_TYPES[i.type]} · {eur(gross(i))} · {INVOICE_STATUS[i.status]}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

async function TabKalkulation({ b }: { b: Job }) {
  const [c, { level }, suppliers, own, fund] = await Promise.all([jobCalc(b.id), requireArea("angebote"), prisma.supplier.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }), ownMaterialCost(b.id), jobFunding(b.id)]);
  const fundParts = c.positions.filter((p) => p.kind === "FUNDING");
  const managed = -fundParts.filter((p) => fund.names.includes(p.name)).reduce((n, p) => n + posTotal(p), 0);
  const hasPositions = c.positions.length > 0;
  const shares = [["Kunde", c.customer, "bg-amber-500"], ["Verbände (Subvention)", c.funding, "bg-emerald-500"]] as const;
  const positive = shares.reduce((n, [, v]) => n + Math.max(0, v), 0);
  const ro = level !== "EDIT" && level !== "REQUEST";
  const row = (k: string, v: number, cls = "") => <div className={`flex justify-between ${cls}`}><span>{k}</span><span>{eur(v)}</span></div>;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-neutral-800 p-4"><div className="text-xs text-neutral-400">Einnahmen gesamt (netto)</div><div className="text-2xl font-bold">{eur(c.revenue)}</div></div>
        <div className="rounded-xl border border-neutral-800 p-4"><div className="text-xs text-neutral-400">Kosten</div><div className="text-2xl font-bold">{eur(c.cost)}</div></div>
        <div className={`rounded-xl border p-4 ${c.margin < 0 ? "border-red-800" : "border-emerald-800"}`}><div className="text-xs text-neutral-400">Deckungsbeitrag</div><div className="text-2xl font-bold">{eur(c.margin)} <span className="text-sm font-normal text-neutral-400">{c.marginPct.toFixed(0)} %</span></div></div>
        <div className="rounded-xl border border-neutral-800 p-4"><div className="text-xs text-neutral-400">Berechnet / offen</div><div className="text-lg font-bold">{eur(c.invoiced)} <span className="text-sm font-normal text-neutral-400">netto</span></div><div className="text-sm text-amber-400">{eur(c.open)} offen</div></div>
      </div>
      <Card title="Wer bezahlt den Stream?">
        {positive > 0 && <div className="mb-3 flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden>{shares.filter(([, v]) => v > 0).map(([k, v, color]) => <div key={k} className={color} style={{ width: `${(v / positive) * 100}%` }} />)}</div>}
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          {shares.map(([k, v, color]) => (
            <div key={k} className="flex items-start gap-2">
              <span className={`mt-1 size-3 shrink-0 rounded-full ${color}`} />
              <div><div className="text-neutral-400">{k}</div><div className="text-lg font-semibold">{eur(v)}{positive > 0 && v > 0 && <span className="ml-1 text-sm font-normal text-neutral-400">{((v / positive) * 100).toFixed(0)} %</span>}</div></div>
            </div>
          ))}
        </div>
        {c.customer < 0 && <p className="mt-3 text-sm text-red-300">Die Subvention ist höher als der Preis der Positionen. Bitte prüfe den Paketpreis.</p>}
        {fundParts.length > 0 && <p className="mt-3 text-sm text-neutral-400">{fundParts.map((p) => `${p.name}${p.description ? ` ${p.description}` : ""}: ${eur(-posTotal(p))}`).join(" · ")}</p>}
        {Math.abs(fund.total - managed) > 0.005 && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-amber-700 bg-amber-500/10 p-3 text-sm text-amber-100">
            <span className="flex-1">Nach den Einstellungen gibt es {fund.lines.map((l) => `${eur(l.amount)} ${l.name} ${l.description}`).join(" und ") || "für diesen Job keine Subvention"}. Im Job {managed > 0 ? `stehen ${eur(managed)}` : "ist noch nichts eingetragen"}.{!hasPositions && " Importiere zuerst die Anfrage in die Positionen."}</span>
            {!ro && hasPositions && <form action={applyFunding}><input type="hidden" name="bookingId" value={b.id} /><button className="btn-ghost !py-1.5 text-sm">Übernehmen</button></form>}
          </div>
        )}
      </Card>
      <Card title="Kostenübersicht">
        <div className="max-w-sm space-y-1 text-sm">
          {row("Zumiete / Fremdleistung (EK)", c.rentCost)}
          {row("Honorare & Fahrtkosten Crew", c.staffCost)}
          {row("Nebenkosten", c.extra)}
          {row("Summe Kosten", c.cost, "border-t border-neutral-700 pt-1 font-semibold")}
          {own.total > 0 && row("Verschleiß eigenes Material (rechnerisch)", own.total, "pt-2 text-neutral-400")}
          {own.total > 0 && row("Bleibt danach übrig", c.margin - own.total, "text-neutral-400")}
        </div>
        <p className="mt-2 text-xs text-neutral-500">Der Verschleiß eigener Geräte kommt aus dem <Link href="/backoffice/kalkulation" className="text-amber-400">Kostenrechner</Link> und zählt nicht zum Deckungsbeitrag.{own.missing > 0 && ` Bei ${own.missing} Artikeln fehlt der Neupreis.`} Rabatte und Mietstaffel sind im Erlös schon berücksichtigt.</p>
      </Card>
      <Card title="Zumiete & Fremdleistung (Lieferant, Status, Einkauf)">
        {c.rentIn.length === 0 && <p className="text-sm text-neutral-500">Keine Zumiet-Positionen. Markiere im Positionen-Editor „Zum.“, dann erscheinen sie hier.</p>}
        {c.rentIn.map((p) => (
          <form key={p.id} action={saveCostPrice} className="flex flex-wrap items-center gap-2 border-b border-neutral-800 py-1.5 text-sm">
            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="bookingId" value={b.id} />
            <span className="flex-1">{p.quantity.toLocaleString("de-DE")}× {p.name} <span className="text-xs text-neutral-500">Faktor {p.days.toLocaleString("de-DE")} · VK {eur(p.unitPrice)}</span></span>
            {p.rentIn && (
              <>
                <select name="supplierId" defaultValue={p.supplierId ?? ""} disabled={ro} className="input !w-auto !py-1 text-xs"><option value="">Lieferant …</option>{suppliers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <select name="rentStatus" defaultValue={p.rentStatus ?? "OFFEN"} disabled={ro} className={`input !w-auto !py-1 text-xs ${p.rentStatus === "BESTAETIGT" ? "text-emerald-400" : p.rentStatus === "ANGEFRAGT" ? "text-amber-400" : p.rentStatus === "ABGESAGT" ? "text-red-400" : ""}`}>{Object.entries(RENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </>
            )}
            <label className="text-xs text-neutral-400">EK je Einheit</label>
            <input name="costPrice" defaultValue={p.costPrice || ""} disabled={ro} className="input !w-24 !py-1" />
            <span className="w-24 text-right">{eur(p.costPrice * p.quantity * p.days)}</span>
            {!ro && <button className="btn-ghost !py-1 text-xs">✓</button>}
          </form>
        ))}
      </Card>
      <Card title="Honorare (Freelancer)">
        {c.staff.length === 0 && <p className="text-sm text-neutral-500">Noch kein Personal angefragt.</p>}
        {c.staff.map((s) => (
          <form key={s.id} action={saveStaffFee} className="flex flex-wrap items-center gap-2 border-b border-neutral-800 py-1.5 text-sm">
            <input type="hidden" name="id" value={s.id} /><input type="hidden" name="bookingId" value={b.id} />
            <span className="flex-1">{s.user.name} <span className="text-xs text-neutral-500">{s.task} · {s.days.length} Tag(e) · {s.status === "ZUGESAGT" ? "zugesagt" : "angefragt"}</span></span>
            <label className="text-xs text-neutral-400">Honorar</label>
            <input name="fee" defaultValue={s.fee ?? ""} disabled={ro} className="input !w-24 !py-1" />
            <label className="text-xs text-neutral-400">Fahrt</label>
            <input name="travelCost" defaultValue={s.travelCost ?? ""} disabled={ro} className="input !w-20 !py-1" />
            {!ro && <button className="btn-ghost !py-1 text-xs">✓</button>}
          </form>
        ))}
      </Card>
      <Card title="Nebenkosten">
        {c.costs.map((x) => (
          <div key={x.id} className="flex items-center gap-2 border-b border-neutral-800 py-1.5 text-sm">
            <span className="w-40 text-xs text-neutral-400">{COST_CATS[x.category] ?? x.category}</span>
            <span className="flex-1">{x.name}</span>
            <span>{eur(x.amount)}</span>
            {!ro && <form action={deleteJobCost}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="bookingId" value={b.id} /><button className="text-red-400">×</button></form>}
          </div>
        ))}
        {!ro && (
          <form action={saveJobCost} className="mt-2 flex flex-wrap gap-2 text-sm">
            <input type="hidden" name="bookingId" value={b.id} />
            <select name="category" className="input !w-auto">{Object.entries(COST_CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <input name="name" placeholder="Bezeichnung" className="input flex-1" />
            <input name="amount" placeholder="Betrag €" required className="input !w-28" />
            <button className="btn-ghost">Hinzufügen</button>
          </form>
        )}
      </Card>
      <DocPanel b={b} />
    </div>
  );
}

async function TabSendung({ b }: { b: Job }) {
  const [rundown, checks, files, h] = await Promise.all([
    prisma.rundownItem.findMany({ where: { bookingId: b.id }, orderBy: [{ date: "asc" }, { sortOrder: "asc" }] }),
    prisma.techCheck.findMany({ where: { bookingId: b.id }, orderBy: { at: "desc" } }),
    prisma.customerFile.findMany({ where: { bookingId: b.id, complete: true }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, size: true, mime: true, uploadedBy: true, visibleToCustomer: true, createdAt: true } }),
    headers(),
  ]);
  const full = await prisma.bookingRequest.findUniqueOrThrow({ where: { id: b.id }, select: { portalToken: true, portalAuto: true, portalBlocked: true, status: true, reportViews: true, reportPeak: true, reportText: true, reportLinks: true } });
  const { level } = await requireArea("jobs");
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
  const dayOpts = b.days.map((d) => d.date.toISOString().slice(0, 10));
  const fields = (r?: (typeof rundown)[number]) => (
    <>
      <select name="date" defaultValue={r?.date?.toISOString().slice(0, 10) ?? dayOpts[0] ?? ""} className="input !w-auto !py-1 text-xs">{dayOpts.map((d) => <option key={d} value={d}>{new Date(d).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}</option>)}<option value="">–</option></select>
      <input name="time" type="time" defaultValue={r?.time ?? ""} className="input !w-24 !py-1" />
      <input name="durationMin" type="number" placeholder="min" defaultValue={r?.durationMin ?? ""} className="input !w-16 !py-1" />
      <select name="kind" defaultValue={r?.kind ?? "KLASSE"} className="input !w-auto !py-1 text-xs">{Object.entries(RUNDOWN_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
      <input name="title" defaultValue={r?.title} placeholder="z. B. 3,5 t Standard" required className="input min-w-40 flex-1 !py-1" />
      <input name="note" defaultValue={r?.note ?? ""} placeholder="Notiz (Sponsor, Gast …)" className="input !w-48 !py-1" />
    </>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <Card title="Sendeablauf (Rundown)">
          <div className="mb-2 flex flex-wrap gap-2 text-sm">
            <Link href={`/backoffice/anfragen/${b.id}/ablauf`} target="_blank" className="btn-ghost !py-1">🖨 Ablauf drucken (Regie)</Link>
            {b.classes && <form action={importClasses}><Hidden id={b.id} /><button className="btn-ghost !py-1">Klassen aus Anfrage übernehmen</button></form>}
            <span className="self-center text-xs text-neutral-500">Die Regie hakt die Punkte in der Team-App ab.</span>
          </div>
          <div className="space-y-1">
            {rundown.map((r, i) => (
              <div key={r.id} className={`flex flex-wrap items-center gap-1.5 rounded-lg border-l-4 bg-neutral-900/60 p-1.5 ${r.done ? "opacity-50" : ""}`} style={{ borderLeftColor: RUNDOWN_KINDS[r.kind]?.color }}>
                <form action={saveRundownItem} className="flex flex-1 flex-wrap items-center gap-1.5">
                  <Hidden id={b.id} /><input type="hidden" name="itemId" value={r.id} />
                  {fields(r)}
                  <button className="text-xs text-amber-400">speichern</button>
                </form>
                <form action={moveRundownItem}><Hidden id={b.id} /><input type="hidden" name="itemId" value={r.id} /><input type="hidden" name="dir" value="up" /><button disabled={i === 0} className="px-1 text-xs text-neutral-400">↑</button></form>
                <form action={moveRundownItem}><Hidden id={b.id} /><input type="hidden" name="itemId" value={r.id} /><input type="hidden" name="dir" value="down" /><button disabled={i === rundown.length - 1} className="px-1 text-xs text-neutral-400">↓</button></form>
                <form action={deleteRundownItem}><Hidden id={b.id} /><input type="hidden" name="itemId" value={r.id} /><button className="px-1 text-xs text-red-400">×</button></form>
              </div>
            ))}
          </div>
          <form action={saveRundownItem} className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-neutral-800 pt-2">
            <Hidden id={b.id} />
            {fields()}
            <button className="btn-ghost !py-1">＋ Punkt</button>
          </form>
        </Card>
      </div>
      <Card title="Technik-Checks vor Ort">
        {checks.length === 0 && <p className="text-sm text-neutral-500">Noch kein Check. Das Team füllt ihn in der Team-App unter „Technik-Check“ aus (mit Leitungstest).</p>}
        {checks.map((c) => {
          const items = (c.items as { label: string; ok: boolean }[] | null) ?? [];
          return (
            <div key={c.id} className="border-b border-neutral-800 py-2 text-sm">
              <div className="flex justify-between"><span>{c.at.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · {c.by}</span><span className={items.every((x) => x.ok) ? "text-emerald-400" : "text-amber-400"}>{items.filter((x) => x.ok).length}/{items.length || TECH_ITEMS.length} ok</span></div>
              <div className="text-xs text-neutral-400">{c.connection}{c.uploadMbps != null && ` · ↑ ${c.uploadMbps} / ↓ ${c.downloadMbps ?? "?"} Mbit/s · ${c.pingMs ?? "?"} ms`}</div>
              {c.notes && <div className="text-xs">{c.notes}</div>}
            </div>
          );
        })}
        {checks.length > 0 && <Link href={`/backoffice/anfragen/${b.id}/protokoll`} target="_blank" className="mt-2 inline-block text-sm text-amber-400">🖨 Technik-Protokoll für den Veranstalter</Link>}
      </Card>
      <Card title="Kundenportal">
        {full.portalToken ? (
          <div className="space-y-2 text-sm">
            <p>Der Kunde sieht Status, Termine, Sendeablauf, Auftraggebermappe, Rechnungen und die unten freigegebenen Dateien.{portalUploadOpen(full) ? " Eigene Dateien kann er dort hochladen." : " Hochladen kann er erst, wenn ein Angebot freigegeben ist."}</p>
            <a href={`/portal/${full.portalToken}`} target="_blank" className="block break-all font-mono text-xs text-amber-400">{origin}/portal/{full.portalToken}</a>
            {!portalUploadOpen(full) && <form action={enablePortal}><Hidden id={b.id} /><button className="btn-ghost !py-1.5">Hochladen schon jetzt erlauben</button></form>}
            <form action={disablePortal}><Hidden id={b.id} /><button className="text-xs text-red-400">Link sperren</button></form>
          </div>
        ) : (
          <>
            {full.portalBlocked && <p className="mb-2 text-sm">Das Portal ist gesperrt. Mails und Mappe enthalten keinen Link dorthin.</p>}
            <form action={enablePortal}><Hidden id={b.id} /><button className="btn-primary !py-1.5">🔗 {full.portalBlocked ? "Portal wieder freigeben (neuer Link)" : "Kundenportal-Link erzeugen"}</button></form>
          </>
        )}
        <h3 className="mt-4 text-sm font-semibold">Dateien ({files.length})</h3>
        <p className="text-xs text-neutral-400">Dateien, die ihr hier hochladet, sieht der Kunde erst nach der Freigabe.</p>
        {files.map((f) => (
          <div key={f.id} className="flex flex-wrap items-center gap-2 border-b border-neutral-800 py-1 text-sm">
            <a href={`/dateien/${f.id}`} target="_blank" className="min-w-40 flex-1 truncate text-amber-400">{f.mime.startsWith("image/") ? "🖼" : f.mime.startsWith("video/") ? "🎬" : "📄"} {f.name}</a>
            <a href={`/dateien/${f.id}?dl=1`} className="text-xs text-neutral-400 hover:text-white" title="Herunterladen">⤓</a>
            <span className="text-xs text-neutral-500">{fmtSize(f.size)} · {f.uploadedBy} · {f.createdAt.toLocaleDateString("de-DE")}</span>
            {f.uploadedBy !== PORTAL_UPLOADER && (
              <form action={toggleFileVisible}><Hidden id={b.id} /><input type="hidden" name="fileId" value={f.id} /><input type="hidden" name="visible" value={f.visibleToCustomer ? "0" : "1"} /><button className={`text-xs underline ${f.visibleToCustomer ? "text-emerald-400" : "text-neutral-400"}`}>{f.visibleToCustomer ? "✓ im Portal, ausblenden" : "Für Kunden freigeben"}</button></form>
            )}
            <form action={deleteCustomerFile}><Hidden id={b.id} /><input type="hidden" name="fileId" value={f.id} /><button className="text-xs text-red-400">×</button></form>
          </div>
        ))}
        {level === "EDIT" && <FileUpload bookingId={b.id} />}
      </Card>
      <Card title="Bericht nach der Veranstaltung">
        <form action={saveReport} className="grid gap-2 text-sm sm:grid-cols-2">
          <Hidden id={b.id} />
          <label>Aufrufe gesamt<input name="reportViews" type="number" defaultValue={full.reportViews ?? ""} className="input mt-1" /></label>
          <label>Zuschauer gleichzeitig (Spitze)<input name="reportPeak" type="number" defaultValue={full.reportPeak ?? ""} className="input mt-1" /></label>
          <label className="sm:col-span-2">Zusammenfassung / Highlights<textarea name="reportText" rows={3} defaultValue={full.reportText ?? ""} className="input mt-1" /></label>
          <label className="sm:col-span-2">Links (Aufzeichnung, Clips, Fotos – eine Zeile je Link)<textarea name="reportLinks" rows={2} defaultValue={full.reportLinks ?? ""} className="input mt-1" /></label>
          <div className="flex gap-2"><button className="btn-ghost">Speichern</button><Link href={`/backoffice/anfragen/${b.id}/bericht`} target="_blank" className="btn-ghost">🖨 Bericht drucken</Link></div>
        </form>
      </Card>
      <Card title="Nächstes Jahr">
        <p className="mb-2 text-sm text-neutral-400">Legt einen neuen Job mit gleichen Eckdaten an: Tage ein Jahr später (gleicher Wochentag), Add-ons, Positionen, Zeiten und Sendeablauf. Personal, Angebote und Rechnungen werden nicht kopiert.</p>
        <form action={copyJobNextYear}><Hidden id={b.id} /><button className="btn-primary !py-1.5">⟳ Job fürs nächste Jahr kopieren</button></form>
      </Card>
    </div>
  );
}
