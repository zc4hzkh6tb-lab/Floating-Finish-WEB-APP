"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ZodError } from "zod";
import {
  LED_PLACEMENTS,
  cameraBudget,
  evaluateRules,
  eventSchema,
  ledOnSiteNeeds,
  ledWallSchema,
  recommendPackage,
  setupSchema,
  type LedPlacement,
  type LedSource,
} from "@/lib/booking";
import { MAX_CONTACTS, OTHER_ROLE, roleList } from "@/lib/contacts";
import { fill } from "@/lib/bookingTexts";
import { fundingFor, listNames, reducePriceText } from "@/lib/funding";
import { textOn } from "@/lib/color";
import { imageUrl } from "@/lib/design";
import type { MasterData } from "@/lib/masterdata";
import { AddressInput } from "./inputs";

type Day = { key: string; date: string; startTime: string; endTime: string; note: string; seriesCodes: string[]; noSeries: boolean };

type Contact = { key: string; role: string; other: string; name: string; phone: string; email: string };
const newContact = (): Contact => ({ key: Math.random().toString(36).slice(2, 10), role: "", other: "", name: "", phone: "", email: "" });

const newDay = (): Day => ({ key: Math.random().toString(36).slice(2, 10), date: "", startTime: "09:00", endTime: "18:00", note: "", seriesCodes: [], noSeries: false });

const fmtDate = (iso: string) => (iso ? new Date(iso + "T00:00:00").toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }) : "ohne Datum");

const euro = (n: number) => `${n.toLocaleString("de-DE", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`;

// Entwurf im Browser-Tab: bleibt beim Zurückgehen und Neuladen erhalten, wird nach dem Senden gelöscht.
const DRAFT_KEY = "ff-buchung-entwurf-v1";
const stepUrl = (i: number) => (i ? `/buchen?schritt=${i + 1}` : "/buchen");
const stepFromUrl = () => Math.max(0, (parseInt(new URLSearchParams(window.location.search).get("schritt") ?? "1", 10) || 1) - 1);

type StepId = "VA" | "SETUP" | "KAMERA" | "ADDON" | "SONSTIGES" | "LED" | "ENDE";
type Errors = Record<string, string>;
const toErrors = (e: ZodError, prefix = ""): Errors =>
  Object.fromEntries(e.issues.map((i) => [prefix + i.path.join("."), i.message]));

export default function BookingWizard({ data, intro, packageImages = {}, addonImages = {} }: { data: MasterData; intro?: React.ReactNode; packageImages?: Record<string, string>; addonImages?: Record<string, string> }) {
  const router = useRouter();
  const t = data.texts;
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Seite 0
  const [event, setEvent] = useState({
    organizer: "",
    contactName: "",
    contactEmail: "",
    contactPhone: "",
    billingName: "",
    billingStreet: "",
    billingZip: "",
    billingCity: "",
    billingCountry: "Deutschland",
    vatId: "",
    billingContactName: "",
    billingContactEmail: "",
    billingContactPhone: "",
    eventName: "",
    eventLocation: "",
    otherSeries: "",
    notes: "",
  });
  const [sameContact, setSameContact] = useState(false); // Ansprechpartner Finanzen ist auch vor Ort zuständig
  const [contacts, setContacts] = useState<Contact[]>([]);
  const roles = roleList(t.weitere_aufgaben);
  const [days, setDays] = useState<Day[]>([newDay()]);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  // Schritt 1
  const [perspectives, setPerspectives] = useState("2");
  const [speakers, setSpeakers] = useState("1");
  const [packageCode, setPackageCode] = useState<string | null>(null);

  // Schritt 2: Add-on-Code -> gewählte Tage
  const [addonDays, setAddonDays] = useState<Record<string, string[]>>({});

  // Schritt 3
  const [ledSourceChoice, setLedSource] = useState<LedSource | "">("");
  const [ledPlayoutChoice, setLedPlayout] = useState("");
  const [wallDayChoice, setWallDays] = useState<string[] | null>(null); // null = alle Tage
  const [led, setLed] = useState({ count: "1", size: "", placements: [] as LedPlacement[], hasMount: false, mountInfo: "", termsAccepted: false });
  const [cameraHint, setCameraHint] = useState(false);

  // Meisterschaften je Tag, in zeitlicher Reihenfolge. Für die ganze Veranstaltung zählt, was an irgendeinem Tag gefahren wird.
  const sorted = useMemo(() => [...days].sort((a, b) => a.date.localeCompare(b.date)), [days]);
  const perDay = useMemo(() => sorted.map((d) => d.seriesCodes), [sorted]);
  const seriesCodes = [...new Set(perDay.flat())];
  const seriesNames = (codes: string[]) => data.series.filter((s) => codes.includes(s.code)).map((s) => s.name);
  const rules = useMemo(() => evaluateRules(data.rules, perDay, data.packages), [data.rules, perDay, data.packages]);
  const allowedPackages = data.packages.filter((p) => p.sortOrder >= rules.minSort);
  const recommended = useMemo(
    () => recommendPackage(allowedPackages, Number(perspectives) || 1, Number(speakers) || 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allowedPackages.map((p) => p.code).join(), perspectives, speakers],
  );
  const chosen = data.packages.find((p) => p.code === packageCode);
  const pkg = chosen && chosen.sortOrder >= rules.minSort ? chosen : rules.customOffer && packageCode === "" ? undefined : recommended;
  // Subvention: je Paket berechnet, sobald eine geförderte Meisterschaft gewählt ist. Der Paketpreis gilt für den ersten Tag.
  const funded = Object.fromEntries(data.packages.map((p) => [p.code, fundingFor(data.funding, p.code, perDay)]));
  const fundVars = (code: string) => ({ verband: listNames(funded[code].parts.map((x) => x.funder)), betrag: euro(funded[code].total) });
  const fundPrice = (p: { code: string; priceCategory: string }) => (funded[p.code].firstDay ? reducePriceText(p.priceCategory, funded[p.code].firstDay) : null);
  const priceOf = (p: { code: string; priceCategory: string }) => fundPrice(p) ?? p.priceCategory;
  const fundNotes = (p: { code: string; priceCategory: string }) =>
    funded[p.code].total
      ? [fill(!fundPrice(p) ? t.setup_subvention_offen : days.length > 1 ? t.setup_subvention_tage : t.setup_subvention, fundVars(p.code)), data.funding.show === "BETRAG" ? fill(t.setup_subvention_betrag, fundVars(p.code)) : ""].filter(Boolean)
      : [];
  /** Zuschuss je Tag zum gewählten Paket, nur wenn der Betrag gezeigt werden soll */
  const fundRows = pkg && data.funding.show === "BETRAG" ? funded[pkg.code].rows : [];
  const demands = data.series.filter((s) => seriesCodes.includes(s.code)).flatMap((s) => { const rules = Object.hasOwn(data.funding.series, s.code) ? data.funding.series[s.code].rules : ""; return rules ? [{ ...s, rules }] : []; });
  const fundTable = fundRows.length > 0 && (
    <div className="rounded-xl border border-emerald-700 bg-emerald-950/40 p-4 text-sm text-emerald-100">
      <h3 className="mb-2 font-semibold text-emerald-300">{t.setup_zuschuss_titel}</h3>
      {fundRows.map((r) => <div key={`${r.day}${r.funder}`} className="flex justify-between gap-3 border-b border-emerald-900 py-1"><span>{fmtDate(sorted[r.day].date)}, {r.funder}</span><span className="whitespace-nowrap">{euro(r.amount)}</span></div>)}
      <div className="flex justify-between gap-3 pt-2 font-semibold"><span>{t.setup_zuschuss_summe}</span><span className="whitespace-nowrap">{euro(funded[pkg!.code].total)}</span></div>
    </div>
  );
  const fundHint = data.packages.some((p) => fundPrice(p)) ? t.va_subvention : t.va_subvention_offen;
  const funders = [...new Set(Object.values(funded).flatMap((f) => f.parts.map((x) => x.funder)))];
  const included = new Set(pkg?.includedAddonCodes ?? []);
  const excluded = new Set(pkg?.excludedAddonCodes ?? []);
  const allAddons = data.addonCategories.flatMap((c) => c.addons);
  const wallAddon = allAddons.find((a) => a.isLedWall);
  const playoutOptions = data.ledPlayouts.filter((o) => o.code !== "NONE");
  const playoutAddonCodes = new Set(data.ledPlayouts.map((o) => o.addonCode).filter(Boolean) as string[]);
  const ledExtras = data.addonCategories.filter((c) => c.group === "LED").flatMap((c) => c.addons).filter((a) => !a.isLedWall && !playoutAddonCodes.has(a.code));

  // LED-Wand: Wand und Bespielung werden aus den Antworten abgeleitet, nicht einzeln angekreuzt
  const wallPossible = !!wallAddon && !excluded.has(wallAddon.code);
  const ledSource = ledSourceChoice === "VON_UNS" && !wallPossible ? "" : ledSourceChoice;
  const wallFromUs = ledSource === "VON_UNS";
  const hasWall = wallFromUs || ledSource === "KUNDE";
  const playout = hasWall ? playoutOptions.find((o) => o.code === ledPlayoutChoice && !(o.addonCode && excluded.has(o.addonCode))) : undefined;
  const ledPlayout = playout?.code ?? (data.ledPlayouts.some((o) => o.code === "NONE") ? "NONE" : "");
  const allDays = days.map((d) => d.key);
  const wallDays = wallDayChoice ? allDays.filter((k) => wallDayChoice.includes(k)) : allDays;

  // Alles, was gebucht wird: angekreuzte Add-ons plus LED-Wand und Bespielung
  const booked: Record<string, string[]> = {};
  for (const [c, keys] of Object.entries(addonDays)) if (!playoutAddonCodes.has(c) && c !== wallAddon?.code && !(ledExtras.some((a) => a.code === c) && !hasWall)) booked[c] = keys;
  if (wallFromUs) booked[wallAddon!.code] = wallDays;
  if (playout?.addonCode) booked[playout.addonCode] = wallFromUs ? wallDays : allDays;
  const selectedAddons = Object.keys(booked).filter((c) => !included.has(c) && !excluded.has(c));

  // Kamera-Zähler
  const cameraCodes = new Set(data.addonCategories.filter((c) => c.group === "KAMERA").flatMap((c) => c.addons.map((a) => a.code)));
  const budgetFor = (map: Record<string, string[]>) =>
    cameraBudget(pkg, Number(perspectives) || 1, cameraCodes, Object.keys(map).filter((c) => !included.has(c) && !excluded.has(c)).map((code) => ({ code, dayKeys: map[code] })));
  const cameras = budgetFor(addonDays);
  const cameraVars = { gesamt: cameras.total, ziel: cameras.limit ?? cameras.total, paket: cameras.included, zusatz: cameras.extra, frei: Math.max(0, (cameras.limit ?? 0) - cameras.total) };
  const packageFull = cameras.packageMax != null && (cameras.limit ?? 0) >= cameras.packageMax;
  const cameraFullText = packageFull ? fill(t.kamera_paketgrenze, { paketname: pkg?.name ?? "", max: Math.max(cameras.packageMax ?? 0, cameras.included) }) : fill(t.kamera_voll, cameraVars);

  // „Sonstiges“ steht mit auf der Add-on-Seite, solange es Add-ons gibt
  const usedGroups = ([["KAMERA", t.kamera_schritt], ["ADDON", t.addon_schritt], ["SONSTIGES", t.sonst_schritt]] as const).filter(([g]) => data.addonCategories.some((c) => c.group === g && c.addons.length));
  const groupSteps = usedGroups.filter(([g]) => g !== "SONSTIGES" || !usedGroups.some(([x]) => x === "ADDON"));
  const groupsOf = (id: StepId): string[] => (id === "ADDON" ? ["ADDON", "SONSTIGES"] : [id]);
  const hasLedStep = playoutOptions.length > 0 || !!wallAddon;
  const steps: { id: StepId; label: string }[] = [
    { id: "VA", label: t.va_schritt },
    { id: "SETUP", label: t.setup_schritt },
    ...groupSteps.map(([id, label]) => ({ id, label })),
    ...(hasLedStep ? [{ id: "LED" as const, label: t.led_schritt }] : []),
    { id: "ENDE", label: t.ende_schritt },
  ];
  const stepId = steps[step].id;
  const stepGroup = groupSteps.find(([g]) => g === stepId)?.[0];

  // ---------- Entwurf und Browser-Verlauf ----------
  const [ready, setReady] = useState(false);
  const [restored, setRestored] = useState(false);
  const sent = useRef(false);
  const stepCount = steps.length;

  useEffect(() => {
    let found = false;
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null");
      if (d) {
        // Nur übernehmen, was es in den aktuellen Stammdaten noch gibt
        const codes = new Set(data.addonCategories.flatMap((c) => c.addons.map((a) => a.code)));
        const sizes = new Set(data.ledSizes.map((x) => x.label));
        setEvent((p) => ({ ...p, ...d.event }));
        // Entwürfe von vor dem 28.12.2026 kennen diese Angaben noch nicht
        setSameContact(!!d.sameContact);
        setContacts(d.contacts ?? []);
        // Ältere Entwürfe kennen nur eine gemeinsame Auswahl für alle Tage
        setDays(d.days.map((x: Day) => ({ ...x, noSeries: !!x.noSeries, seriesCodes: (x.seriesCodes ?? d.seriesCodes ?? []).filter((c: string) => data.series.some((s) => s.code === c)) })));
        setAnswers(d.answers);
        setPerspectives(d.perspectives);
        setSpeakers(d.speakers);
        setPackageCode(d.packageCode);
        setAddonDays(Object.fromEntries(Object.entries(d.addonDays as Record<string, string[]>).filter(([c]) => codes.has(c))));
        setLedSource(d.ledSource);
        setLedPlayout(d.ledPlayout);
        setWallDays(d.wallDays);
        setLed((p) => ({ ...p, ...d.led, size: sizes.has(d.led.size) ? d.led.size : "" }));
        found = true;
      }
    } catch {
      sessionStorage.removeItem(DRAFT_KEY);
    }
    // Ohne Entwurf immer vorne anfangen, auch wenn die Adresse einen späteren Schritt nennt
    if (found) setStep(Math.min(stepFromUrl(), stepCount - 1));
    else if (stepFromUrl()) window.history.replaceState(null, "", stepUrl(0));
    setRestored(found);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onPop = () => {
      if (window.location.pathname !== "/buchen") return;
      setErrors({});
      setCameraHint(false);
      setStep(Math.min(stepFromUrl(), stepCount - 1));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [stepCount]);

  const draft = JSON.stringify({ event, sameContact, contacts, days, answers, perspectives, speakers, packageCode, addonDays, ledSource: ledSourceChoice, ledPlayout: ledPlayoutChoice, wallDays: wallDayChoice, led });
  const emptyDraft = useRef(draft);
  useEffect(() => {
    if (!ready || sent.current || draft === emptyDraft.current) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, draft);
    } catch {
      /* Speicher voll oder gesperrt: Buchung geht trotzdem */
    }
  }, [draft, ready]);

  function restart() {
    sent.current = true;
    sessionStorage.removeItem(DRAFT_KEY);
    window.location.assign("/buchen");
  }

  const eventPayload = () => ({
    ...event,
    ...(sameContact ? { contactName: event.billingContactName, contactEmail: event.billingContactEmail, contactPhone: event.billingContactPhone } : {}),
    extraContacts: contacts.map(({ role, other, name, phone, email }) => ({ role: role === OTHER_ROLE ? other : role, name, phone, email })),
    days,
    seriesCodes,
  });

  function check(id: StepId): Errors {
    const result: Errors = {};
    if (id === "VA") {
      const r = eventSchema.safeParse(eventPayload());
      if (!r.success) Object.assign(result, toErrors(r.error));
      if (data.series.length) days.forEach((d, i) => { if (!d.seriesCodes.length && !d.noSeries) result[`days.${i}.series`] = "Bitte Meisterschaft wählen"; });
      for (const q of data.questions) if (q.required && !answers[q.id]?.trim()) result[`q.${q.id}`] = "Bitte beantworten";
    } else if (id === "SETUP") {
      const r = setupSchema.safeParse({ perspectives, speakers, ledPlayout, packageCode: pkg?.code ?? "", ledWallSource: "KEINE" });
      if (!r.success) Object.assign(result, toErrors(r.error));
      if (!pkg && !rules.customOffer) result.packageCode = "Bitte ein Paket wählen";
    } else if (id === "LED") {
      if (!ledSource) result.ledSource = "Bitte wählen";
      if (hasWall && playoutOptions.length > 0 && !playout) result.ledPlayout = "Bitte wählen";
      if (wallFromUs) {
        const r = ledWallSchema.safeParse(led);
        if (!r.success) Object.assign(result, toErrors(r.error, "led."));
        if (!wallDays.length) result.wallDays = "Mindestens einen Tag wählen";
      }
      for (const a of ledExtras) if (selectedAddons.includes(a.code) && !booked[a.code]?.length) result[`addon.${a.code}`] = "Mindestens einen Tag wählen";
    } else if (id !== "ENDE") {
      const codes = new Set(data.addonCategories.filter((c) => groupsOf(id).includes(c.group)).flatMap((c) => c.addons.map((a) => a.code)));
      for (const c of selectedAddons) if (codes.has(c) && !booked[c]?.length) result[`addon.${c}`] = "Mindestens einen Tag wählen";
      if (id === "KAMERA" && cameras.over) result.cameras = cameras.over === 1 ? "Eine Kamera ist zu viel. Bitte eine abwählen oder die Anzahl erhöhen." : `${cameras.over} Kameras sind zu viel. Bitte abwählen oder die Anzahl erhöhen.`;
    }
    return result;
  }

  function next() {
    const result = check(stepId);
    setErrors(result);
    setCameraHint(false);
    if (Object.keys(result).length) {
      // Das Formular ist lang: zur ersten markierten Stelle springen
      requestAnimationFrame(() => document.querySelector(".text-red-400")?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }
    window.history.pushState(null, "", stepUrl(step + 1));
    setStep(step + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  /** Zurück zu einem früheren Schritt über den Browser-Verlauf: Jeder Schritt hat genau einen Eintrag. */
  const goBackTo = (target: number) => window.history.go(target - step);

  async function submit() {
    // Mit den Browser-Tasten lassen sich Schritte überspringen, deshalb vor dem Senden alles noch einmal prüfen
    const bad = steps.findIndex((x) => Object.keys(check(x.id)).length > 0);
    if (bad >= 0) {
      const result = check(steps[bad].id);
      window.addEventListener("popstate", () => setErrors(result), { once: true });
      goBackTo(bad);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    const body = {
      event: eventPayload(),
      answers,
      setup: { perspectives, speakers, ledPlayout, packageCode: pkg?.code ?? "", ledWallSource: ledSource || "KEINE" },
      addons: selectedAddons.map((code) => ({ code, dayKeys: booked[code] })),
      ledWall: wallFromUs ? led : null,
    };
    try {
      const res = await fetch("/api/anfragen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Senden fehlgeschlagen");
      sent.current = true;
      sessionStorage.removeItem(DRAFT_KEY);
      router.push(`/buchen/danke?nr=${json.number}`);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Senden fehlgeschlagen");
      setSubmitting(false);
    }
  }

  /** Änderung an Add-ons übernehmen, außer sie sprengt die gewählte Kamerazahl. Dann Hinweis zeigen. */
  function applyAddons(code: string, n: Record<string, string[]>) {
    if (cameraCodes.has(code)) {
      const b = budgetFor(n);
      const blocked = b.over > 0 && b.total > cameras.total;
      setCameraHint(blocked);
      if (blocked) return;
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== "cameras")));
    }
    setAddonDays(n);
  }
  function toggleAddon(code: string) {
    const n = { ...addonDays };
    if (n[code]) delete n[code];
    else n[code] = allDays;
    applyAddons(code, n);
  }
  function toggleAddonDay(code: string, key: string) {
    const cur = addonDays[code] ?? [];
    applyAddons(code, { ...addonDays, [code]: cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key] });
  }
  function removeDay(key: string) {
    setDays((p) => p.filter((x) => x.key !== key));
    setAddonDays((p) => Object.fromEntries(Object.entries(p).map(([c, keys]) => [c, keys.filter((k) => k !== key)])));
  }

  const setEv = (k: keyof typeof event) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setEvent((p) => ({ ...p, [k]: e.target.value }));

  const evField = (k: Exclude<keyof typeof event, "notes">, label: string, attrs: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} error={errors[k]}><input className="input" {...attrs} value={event[k]} onChange={setEv(k)} /></Field>
  );

  const renderAddon = (a: (typeof allAddons)[number]) => {
                  const inc = included.has(a.code);
                  const exc = !inc && excluded.has(a.code);
                  const sel = !inc && !exc && !!addonDays[a.code];
                  return (
                    <div key={a.code} className={`rounded-lg border p-3 ${sel ? "border-amber-500 bg-amber-500/5" : "border-neutral-700"} ${inc ? "opacity-70" : ""} ${exc ? "opacity-40" : ""}`}>
                      <label className="flex cursor-pointer items-center gap-3">
                        <input type="checkbox" className="size-4 accent-amber-500" disabled={inc || exc} checked={inc || sel} onChange={() => toggleAddon(a.code)} />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {addonImages[a.code] && <img src={imageUrl(addonImages[a.code])} alt="" loading="lazy" className="h-14 w-20 shrink-0 rounded-md object-cover" />}
                        <span className="flex-1">{a.name}</span>
                        {inc ? (
                          <span className="rounded bg-emerald-700/40 px-2 py-0.5 text-xs text-emerald-300">im Paket enthalten</span>
                        ) : exc ? (
                          <span className="rounded bg-neutral-800 px-2 py-0.5 text-xs text-neutral-400">nicht mit Paket {pkg?.name}</span>
                        ) : (
                          <span className="text-sm text-neutral-400">{a.priceHint ?? "Preis folgt"}</span>
                        )}
                      </label>
                      {sel && (
                        <div className="mt-3 flex flex-wrap gap-2 pl-7">
                          {days.map((d) => (
                            <Chip key={d.key} small active={addonDays[a.code]?.includes(d.key)} onClick={() => toggleAddonDay(a.code, d.key)}>{fmtDate(d.date)}</Chip>
                          ))}
                          {errors[`addon.${a.code}`] && <p className="w-full text-sm text-red-400">{errors[`addon.${a.code}`]}</p>}
                        </div>
                      )}
                    </div>
                  );
  };

  const payload = eventPayload();
  const ledSourceText = { VON_UNS: t.led_von_uns_text, KUNDE: t.led_vom_kunden_text, KEINE: t.led_keine_text, "": "" }[ledSource];
  const needs = ledOnSiteNeeds({ count: Number(led.count) || 1, size: led.size, placements: led.placements, hasMount: led.hasMount }, t, data.ledSizes.find((x) => x.label === led.size));

  return (
    <>
    {step === 0 && intro}
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 sm:hidden">
        <div className="flex items-baseline justify-between gap-3 text-sm"><span className="font-semibold text-amber-400">{steps[step].label}</span><span className="text-neutral-400">Schritt {step + 1} von {steps.length}</span></div>
        <div className="mt-2 flex gap-1" aria-hidden>{steps.map((s, i) => <span key={s.id} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-amber-500" : "bg-neutral-800"}`} />)}</div>
      </div>
      <ol className="mb-8 hidden flex-wrap gap-2 text-sm sm:flex">
        {steps.map((s, i) => (
          <li
            key={s.id}
            className={`rounded-full px-3 py-1 ${i === step ? "bg-amber-500 font-semibold text-black" : i < step ? "bg-neutral-700 text-neutral-200" : "bg-neutral-800 text-neutral-500"}`}
          >
            {i + 1}. {s.label}
          </li>
        ))}
      </ol>

      {restored && step === 0 && (
        <p className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-700 bg-neutral-900 p-3 text-sm text-neutral-300">
          Deine Angaben von vorhin sind noch da.
          <button type="button" className="text-amber-400 hover:underline" onClick={restart}>Von vorne anfangen</button>
        </p>
      )}

      {stepId === "VA" && (
        <section className="space-y-6">
          <h2 className="text-2xl font-bold">{t.va_titel}</h2>
          <Intro text={t.va_einleitung} />
          <Grid>
            <Field label={t.va_veranstalter} error={errors.organizer}><input className="input" value={event.organizer} onChange={setEv("organizer")} onBlur={() => setEvent((p) => (p.billingName ? p : { ...p, billingName: p.organizer }))} /></Field>
            <Field label={t.va_name} error={errors.eventName}><input className="input" value={event.eventName} onChange={setEv("eventName")} /></Field>
            <div><span className="mb-1 block text-sm text-neutral-400">{t.va_ort}</span><AddressInput value={event.eventLocation} onChange={(v) => setEvent((p) => ({ ...p, eventLocation: v }))} />{errors.eventLocation && <p className="mt-1 text-sm text-red-400">{errors.eventLocation}</p>}</div>
          </Grid>

          <Block title={t.rechnung_titel} text={t.rechnung_text}>
            <Grid>
              {evField("billingName", t.rechnung_name, { autoComplete: "billing organization" })}
              {evField("vatId", t.rechnung_ust, { placeholder: "z. B. DE123456789" })}
              {evField("billingStreet", "Straße und Hausnummer", { autoComplete: "billing street-address" })}
              <div className="grid grid-cols-[110px_1fr] gap-4">
                {evField("billingZip", "PLZ", { autoComplete: "billing postal-code" })}
                {evField("billingCity", "Ort", { autoComplete: "billing address-level2" })}
              </div>
              {evField("billingCountry", "Land", { autoComplete: "billing country-name" })}
              {evField("billingContactName", t.rechnung_kontakt)}
              {evField("billingContactPhone", t.kontakt_telefon, { type: "tel" })}
              {evField("billingContactEmail", t.va_email, { type: "email" })}
            </Grid>
          </Block>

          <Block title={t.vorort_titel} text={t.vorort_text}>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" className="size-4 accent-amber-500" checked={sameContact} onChange={(e) => setSameContact(e.target.checked)} />
              {t.vorort_gleich}
            </label>
            {!sameContact && (
              <Grid>
                {evField("contactName", t.kontakt_name)}
                {evField("contactPhone", t.kontakt_telefon, { type: "tel" })}
                {evField("contactEmail", t.va_email, { type: "email" })}
              </Grid>
            )}
          </Block>

          <Block title={t.weitere_titel} text={t.weitere_text}>
            {contacts.map((c, i) => {
              const set = (k: keyof Contact) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { const v = e.target.value; setContacts((p) => p.map((x) => (x.key === c.key ? { ...x, [k]: v } : x))); };
              const err = (k: string) => errors[`extraContacts.${i}.${k}`];
              const roleError = err("role");
              return (
                <div key={c.key} role="group" aria-label={`Weiterer Kontakt ${i + 1}`} className="space-y-3 rounded-lg border border-neutral-700 p-3">
                  <Grid>
                    <Field label="Aufgabe" error={c.role === OTHER_ROLE ? undefined : roleError}>
                      <select className="input" value={c.role} onChange={set("role")}>
                        <option value="">Bitte wählen …</option>
                        {[...roles, ...(c.role && c.role !== OTHER_ROLE && !roles.includes(c.role) ? [c.role] : []), OTHER_ROLE].map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </Field>
                    {c.role === OTHER_ROLE && <Field label="Welche Aufgabe?" error={roleError && "Bitte Aufgabe angeben"}><input className="input" value={c.other} onChange={set("other")} /></Field>}
                    <Field label={t.kontakt_name} error={err("name")}><input className="input" value={c.name} onChange={set("name")} /></Field>
                    <Field label={t.kontakt_telefon} error={err("phone")}><input className="input" type="tel" value={c.phone} onChange={set("phone")} /></Field>
                    <Field label={`${t.va_email} (optional)`} error={err("email")}><input className="input" type="email" value={c.email} onChange={set("email")} /></Field>
                  </Grid>
                  <button type="button" className="btn-ghost" onClick={() => { setContacts((p) => p.filter((x) => x.key !== c.key)); setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith("extraContacts.")))); }}>Entfernen</button>
                </div>
              );
            })}
            {contacts.length < MAX_CONTACTS && <button type="button" className="btn-ghost" onClick={() => setContacts((p) => [...p, newContact()])}>+ Kontakt hinzufügen</button>}
          </Block>

          <div>
            <h3 className="mb-2 font-semibold">{t.va_tage}</h3>
            {errors.days && <p className="mb-2 text-sm text-red-400">{errors.days}</p>}
            <div className="space-y-3">
              {days.map((d, i) => (
                <div key={d.key} className="grid grid-cols-2 gap-2 rounded-lg border border-neutral-700 p-3 sm:grid-cols-[1fr_110px_110px_auto]">
                  <Field label={`Tag ${i + 1}`} error={errors[`days.${i}.date`]}>
                    <input className="input" type="date" value={d.date} onChange={(e) => setDays((p) => p.map((x) => (x.key === d.key ? { ...x, date: e.target.value } : x)))} />
                  </Field>
                  <Field label="Beginn" error={errors[`days.${i}.startTime`]}>
                    <input className="input" type="time" value={d.startTime} onChange={(e) => setDays((p) => p.map((x) => (x.key === d.key ? { ...x, startTime: e.target.value } : x)))} />
                  </Field>
                  <Field label="Ende" error={errors[`days.${i}.endTime`]}>
                    <input className="input" type="time" value={d.endTime} onChange={(e) => setDays((p) => p.map((x) => (x.key === d.key ? { ...x, endTime: e.target.value } : x)))} />
                  </Field>
                  <div className="flex items-end">
                    {days.length > 1 && (
                      <button type="button" className="btn-ghost" onClick={() => removeDay(d.key)}>Entfernen</button>
                    )}
                  </div>
                  {data.series.length > 0 && (
                    <div className="col-span-full" role="group" aria-label={`Tag ${i + 1}: ${t.va_serie_tag}`}>
                      <span className="mb-2 block text-sm text-neutral-400">{t.va_serie_tag}</span>
                      <div className="flex flex-wrap gap-2">
                        {data.series.map((s) => (
                          <Chip key={s.code} color={s.color} active={d.seriesCodes.includes(s.code)} onClick={() => setDays((p) => p.map((x) => (x.key === d.key ? { ...x, noSeries: false, seriesCodes: x.seriesCodes.includes(s.code) ? x.seriesCodes.filter((c) => c !== s.code) : [...x.seriesCodes, s.code] } : x)))}>
                            {s.name}
                          </Chip>
                        ))}
                        <Chip active={d.noSeries} onClick={() => setDays((p) => p.map((x) => (x.key === d.key ? { ...x, noSeries: !x.noSeries, seriesCodes: [] } : x)))}>{t.va_serie_keine}</Chip>
                      </div>
                      {!d.seriesCodes.length && !d.noSeries && errors[`days.${i}.series`] && <p className="mt-1 text-sm text-red-400">{errors[`days.${i}.series`]}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button type="button" className="btn-ghost mt-3" onClick={() => setDays((p) => [...p, newDay()])}>+ Tag hinzufügen</button>
            {((funders.length > 0 && fundHint) || demands.length > 0) && (
              <div role="status" className="mt-3 space-y-3 rounded-lg border border-emerald-700 bg-emerald-950/40 p-3 text-sm text-emerald-100">
                {demands.map((s) => <div key={s.code}><div className="font-semibold">{fill(t.va_vorgaben, { serie: s.name })}</div><p className="whitespace-pre-line">{s.rules}</p></div>)}
                {funders.length > 0 && fundHint && <p className="whitespace-pre-line">{fill(fundHint, { verband: listNames(funders) })}</p>}
              </div>
            )}
          </div>

          <div>
            <Field label={t.va_andere_serie}><input className="input" placeholder={t.va_andere_serie_beispiel} value={event.otherSeries} onChange={setEv("otherSeries")} /></Field>
          </div>

          {data.questions.length > 0 && (
            <Grid>
              {data.questions.map((q) => {
                const v = answers[q.id] ?? "";
                const set = (val: string) => setAnswers((p) => ({ ...p, [q.id]: val }));
                const label = q.label + (q.required ? "" : " (optional)");
                if (q.type === "YESNO")
                  return (
                    <div key={q.id}>
                      <span className="mb-1 block text-sm text-neutral-400">{label}</span>
                      <div className="flex gap-2">
                        <Chip active={v === "ja"} onClick={() => set("ja")}>Ja</Chip>
                        <Chip active={v === "nein"} onClick={() => set("nein")}>Nein</Chip>
                      </div>
                      {q.help && <p className="mt-1 text-xs text-neutral-500">{q.help}</p>}
                      {errors[`q.${q.id}`] && <p className="mt-1 text-sm text-red-400">{errors[`q.${q.id}`]}</p>}
                    </div>
                  );
                return (
                  <div key={q.id}>
                    <Field label={label} error={errors[`q.${q.id}`]}>
                      {q.type === "SELECT" ? (
                        <select className="input" value={v} onChange={(e) => set(e.target.value)}>
                          <option value="">Bitte wählen</option>
                          {q.options.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input className="input" type={q.type === "NUMBER" ? "number" : "text"} value={v} onChange={(e) => set(e.target.value)} />
                      )}
                    </Field>
                    {q.help && <p className="mt-1 text-xs text-neutral-500">{q.help}</p>}
                  </div>
                );
              })}
            </Grid>
          )}
          <Field label={t.va_notizen}><textarea className="input" rows={3} placeholder={t.va_notizen_beispiel} value={event.notes} onChange={setEv("notes")} /></Field>
        </section>
      )}

      {stepId === "SETUP" && (
        <section className="space-y-6">
          <h2 className="text-2xl font-bold">{t.setup_titel}</h2>
          <Intro text={t.setup_einleitung} />
          <Grid>
            <Field label={t.setup_perspektiven} error={errors.perspectives}><input className="input" type="number" min={1} value={perspectives} onChange={(e) => { setPerspectives(e.target.value); setPackageCode(null); }} /></Field>
            <Field label={t.setup_sprecher} error={errors.speakers}><input className="input" type="number" min={0} value={speakers} onChange={(e) => { setSpeakers(e.target.value); setPackageCode(null); }} /></Field>
          </Grid>
          <div className="rounded-lg bg-neutral-900 p-3 text-sm text-neutral-300">
            <div><span className="text-neutral-500">Serie:</span> {[...seriesNames(seriesCodes), event.otherSeries].filter(Boolean).join(", ") || "–"}</div>
          </div>
          <RuleBanner rules={rules} note={t.setup_eigenes_angebot} />
          {rules.topDay != null && t.setup_groesster_tag && (
            <p className="whitespace-pre-line rounded-lg border border-sky-700 bg-sky-950/40 p-3 text-sm text-sky-100">{fill(t.setup_groesster_tag, { tag: fmtDate(sorted[rules.topDay].date), paketname: rules.minPackage?.name ?? "" })}</p>
          )}
          <div>
            <h3 className="mb-2 font-semibold">Paket{rules.customOffer ? " (zur Orientierung, optional)" : ""}</h3>
            {errors.packageCode && <p className="mb-2 text-sm text-red-400">{errors.packageCode}</p>}
            <div className="grid gap-3 sm:grid-cols-3">
              {data.packages.map((p) => {
                const blocked = p.sortOrder < rules.minSort;
                return (
                <button
                  type="button"
                  key={p.code}
                  disabled={blocked}
                  onClick={() => setPackageCode(rules.customOffer && pkg?.code === p.code ? "" : p.code)}
                  className={`flex flex-col rounded-xl border p-4 text-left transition ${blocked ? "cursor-not-allowed border-neutral-800 opacity-40" : pkg?.code === p.code ? "border-amber-500 bg-amber-500/10" : "border-neutral-700 hover:border-neutral-500"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {packageImages[p.code] && <img src={imageUrl(packageImages[p.code])} alt="" loading="lazy" className="mb-3 aspect-video w-full rounded-lg object-cover" />}
                  <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <span className="font-semibold">{p.name}</span>
                    <span className="whitespace-nowrap text-amber-400">{priceOf(p)}</span>
                  </div>
                  {fundNotes(p).map((n) => <div key={n} className="mt-1 text-xs text-emerald-300">{n}</div>)}
                  {recommended?.code === p.code && <div className="mt-1 text-xs font-semibold uppercase text-amber-400">Empfohlen</div>}
                  <p className="mt-2 text-sm text-neutral-400">{p.description}</p>
                  {p.rigText && <p className="mt-2 text-sm text-neutral-300">{p.rigText}</p>}
                  {p.customerItems.length > 0 && (
                    <ul className="mt-2 list-disc pl-4 text-xs text-neutral-400">{p.customerItems.map((i) => <li key={i}>{i}</li>)}</ul>
                  )}
                  {blocked && rules.minPackage && <p className="mt-2 text-xs text-red-300">Bei den gewählten Serien mindestens {rules.minPackage.name}</p>}
                </button>
                );
              })}
            </div>
          </div>
          {fundTable}
        </section>
      )}

      {stepGroup && (
        <section className="space-y-8">
          <div>
            <h2 className="text-2xl font-bold">{stepGroup === "KAMERA" ? t.kamera_titel : stepGroup === "ADDON" ? t.addon_titel : t.sonst_titel}</h2>
            <Intro text={stepGroup === "KAMERA" ? t.kamera_einleitung : stepGroup === "ADDON" ? t.addon_einleitung : t.sonst_einleitung} />
          </div>
          {stepGroup === "KAMERA" && cameras.limit != null && (
            <div className={`sticky top-2 z-20 rounded-xl border bg-neutral-900 p-4 shadow-lg ${cameraHint || cameras.over ? "border-amber-500" : "border-neutral-700"}`} role="status">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">{fill(t.kamera_zaehler, cameraVars)}</div>
                  {t.kamera_zaehler_detail && <div className="text-sm text-neutral-400">{fill(t.kamera_zaehler_detail, cameraVars)}</div>}
                </div>
                {Math.max(cameras.limit, cameras.total) <= 16 && (
                  <div className="flex flex-wrap gap-1.5" aria-hidden>
                    {Array.from({ length: Math.max(cameras.limit, cameras.total) }, (_, i) => (
                      <span key={i} className={`size-3.5 rounded-full border ${i >= cameras.limit! ? "border-red-500 bg-red-500" : i < cameras.included ? "border-emerald-500 bg-emerald-500" : i < cameras.total ? "border-amber-500 bg-amber-500" : "border-neutral-500"}`} />
                    ))}
                  </div>
                )}
              </div>
              {errors.cameras && <p className="mt-2 text-sm text-red-400">{errors.cameras}</p>}
              {(cameraHint || cameras.over > 0) && (
                <div className="mt-3 border-t border-neutral-700 pt-3 text-sm text-amber-200">
                  <p className="whitespace-pre-line">{cameraFullText}</p>
                  <div className="mt-2">
                    {packageFull ? (
                      <button type="button" className="btn-ghost" onClick={() => goBackTo(1)}>Paket ändern</button>
                    ) : (
                      <button type="button" className="btn-ghost" onClick={() => { setPerspectives(String(Math.max(cameras.total, cameras.limit! + 1))); setCameraHint(false); setErrors({}); }}>
                        Auf {Math.max(cameras.total, cameras.limit + 1)} Kameras erhöhen
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          {usedGroups.filter(([g]) => groupsOf(stepGroup).includes(g)).map(([group]) => (
            <div key={group} className="space-y-8">
              {group !== stepGroup && (
                <div className="border-t border-neutral-800 pt-8">
                  <h2 className="text-xl font-bold">{t.sonst_titel}</h2>
                  {t.sonst_einleitung !== t.addon_einleitung && <Intro text={t.sonst_einleitung} />}
                </div>
              )}
              {data.addonCategories.filter((c) => c.group === group).map((cat) => (
                <div key={cat.code}>
                  <h3 className="mb-3 font-semibold">{cat.name}</h3>
                  <div className="space-y-2">{cat.addons.map((a) => renderAddon(a))}</div>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}

      {stepId === "LED" && (
        <section className="space-y-8">
          <h2 className="text-2xl font-bold">{t.led_titel}</h2>
          <div>
            <h3 className="mb-3 text-lg font-semibold">{t.led_frage_quelle}</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              {wallAddon && <Choice active={wallFromUs} disabled={!wallPossible} title={t.led_von_uns} sub={wallPossible ? wallAddon.priceHint : `nicht mit Paket ${pkg?.name}`} onClick={() => setLedSource("VON_UNS")} />}
              <Choice active={ledSource === "KUNDE"} title={t.led_vom_kunden} onClick={() => setLedSource("KUNDE")} />
              <Choice active={ledSource === "KEINE"} title={t.led_keine} onClick={() => setLedSource("KEINE")} />
            </div>
            {errors.ledSource && !ledSource && <p className="mt-2 text-sm text-red-400">{errors.ledSource}</p>}
            {ledSourceText && <p className="mt-3 whitespace-pre-line rounded-xl border border-neutral-700 bg-neutral-900 p-4 text-neutral-200">{ledSourceText}</p>}
          </div>

          {hasWall && playoutOptions.length > 0 && (
            <div>
              <h3 className="mb-3 text-lg font-semibold">{t.led_frage_inhalt}</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {playoutOptions.map((o) => {
                  const blocked = !!o.addonCode && excluded.has(o.addonCode);
                  return <Choice key={o.code} active={playout?.code === o.code} disabled={blocked} title={o.name} sub={blocked ? `nicht mit Paket ${pkg?.name}` : o.description} onClick={() => setLedPlayout(o.code)} />;
                })}
              </div>
              {errors.ledPlayout && !playout && <p className="mt-2 text-sm text-red-400">{errors.ledPlayout}</p>}
            </div>
          )}

          {wallFromUs && (
            <div className="space-y-6 rounded-xl border border-neutral-700 p-4">
              <h3 className="text-lg font-semibold">{t.led_details}</h3>
              <div>
                <span className="mb-1 block text-sm text-neutral-400">{t.led_tage}</span>
                <div className="flex flex-wrap gap-2">
                  {days.map((d) => (
                    <Chip key={d.key} small active={wallDays.includes(d.key)} onClick={() => setWallDays(wallDays.includes(d.key) ? wallDays.filter((k) => k !== d.key) : [...wallDays, d.key])}>{fmtDate(d.date)}</Chip>
                  ))}
                </div>
                {errors.wallDays && <p className="mt-2 text-sm text-red-400">{errors.wallDays}</p>}
              </div>
              <Grid>
                <Field label={t.led_anzahl} error={errors["led.count"]}><input className="input" type="number" min={1} value={led.count} onChange={(e) => setLed((p) => ({ ...p, count: e.target.value }))} /></Field>
                <Field label={t.led_groesse} error={errors["led.size"]}>
                  <select className="input" value={led.size} onChange={(e) => setLed((p) => ({ ...p, size: e.target.value }))}>
                    <option value="">Bitte wählen</option>
                    {data.ledSizes.map((x) => <option key={x.label}>{x.label}</option>)}
                  </select>
                </Field>
              </Grid>
              <div>
                <h3 className="mb-2 font-semibold">{t.led_platz}</h3>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(LED_PLACEMENTS) as LedPlacement[]).map((k) => (
                    <Chip key={k} active={led.placements.includes(k)} onClick={() => setLed((p) => ({ ...p, placements: p.placements.includes(k) ? p.placements.filter((x) => x !== k) : [...p.placements, k] }))}>
                      {LED_PLACEMENTS[k]}
                    </Chip>
                  ))}
                </div>
                {errors["led.placements"] && <p className="mt-2 text-sm text-red-400">{errors["led.placements"]}</p>}
              </div>
              <div>
                <h3 className="mb-2 font-semibold">{t.led_staenderwerk}</h3>
                <div className="flex gap-2">
                  <Chip active={led.hasMount} onClick={() => setLed((p) => ({ ...p, hasMount: true }))}>Ja</Chip>
                  <Chip active={!led.hasMount} onClick={() => setLed((p) => ({ ...p, hasMount: false, termsAccepted: false }))}>Nein</Chip>
                </div>
                {led.hasMount && (
                  <div className="mt-3 space-y-3">
                    <Field label={t.led_staenderwerk_welches}><input className="input" value={led.mountInfo} onChange={(e) => setLed((p) => ({ ...p, mountInfo: e.target.value }))} /></Field>
                    <div className="rounded-xl border border-amber-600 bg-amber-950/30 p-4 text-sm text-amber-100">
                      <h4 className="mb-1 font-semibold text-amber-300">{t.led_haftung_titel}</h4>
                      <p className="whitespace-pre-line">{t.led_haftung}</p>
                      <label className="mt-3 flex cursor-pointer items-start gap-3 font-medium">
                        <input type="checkbox" className="mt-0.5 size-4 accent-amber-500" checked={led.termsAccepted} onChange={(e) => setLed((p) => ({ ...p, termsAccepted: e.target.checked }))} />
                        {t.led_haftung_ok}
                      </label>
                      {errors["led.termsAccepted"] && !led.termsAccepted && <p className="mt-2 text-red-400">{errors["led.termsAccepted"]}</p>}
                    </div>
                  </div>
                )}
              </div>
              {led.size && needs.length > 0 && (
                <div className="rounded-xl border border-sky-700 bg-sky-950/40 p-4">
                  <h3 className="mb-2 font-semibold text-sky-300">{t.led_bedarf_titel}</h3>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-sky-100">{needs.map((n) => <li key={n}>{n}</li>)}</ul>
                </div>
              )}
            </div>
          )}

          {hasWall && ledExtras.length > 0 && (
            <div>
              <h3 className="mb-3 text-lg font-semibold">{t.led_weitere}</h3>
              <div className="space-y-2">{ledExtras.map((a) => renderAddon(a))}</div>
            </div>
          )}
        </section>
      )}

      {stepId === "ENDE" && (
        <section className="space-y-6">
          <h2 className="text-2xl font-bold">{t.ende_titel}</h2>
          <Intro text={t.ende_einleitung} />
          <RuleBanner rules={rules} note={t.setup_eigenes_angebot} />
          <Summary title="Veranstaltung">
            <Row k="VA" v={`${event.eventName}, ${event.eventLocation}`} />
            <Row k="Veranstalter" v={event.organizer} />
            <Row k="Tage" v={sorted.map((d) => `${fmtDate(d.date)} ${d.startTime}–${d.endTime}${d.seriesCodes.length ? ` (${seriesNames(d.seriesCodes).join(", ")})` : ""}`).join(" · ")} />
            <Row k="Serien" v={[...seriesNames(seriesCodes), event.otherSeries].filter(Boolean).join(", ") || "–"} />
            {data.questions.filter((q) => answers[q.id]).map((q) => (
              <Row key={q.id} k={q.label} v={q.type === "YESNO" ? (answers[q.id] === "ja" ? "Ja" : "Nein") : answers[q.id]} />
            ))}
            {demands.map((x) => <Row key={x.code} k={fill(t.va_vorgaben, { serie: x.name })} v={x.rules} />)}
            {event.notes && <Row k="Nachricht" v={event.notes} />}
          </Summary>
          <Summary title="Rechnung und Kontakte">
            <Row k="Rechnung an" v={[event.billingName, event.billingStreet, `${event.billingZip} ${event.billingCity}`, event.billingCountry].join(", ")} />
            {event.vatId && <Row k="Umsatzsteuer-ID" v={event.vatId} />}
            <Row k="Finanzen" v={[event.billingContactName, event.billingContactPhone, event.billingContactEmail].join(", ")} />
            <Row k="Vor Ort" v={[payload.contactName, payload.contactPhone, payload.contactEmail].join(", ")} />
            {payload.extraContacts.map((c, i) => <Row key={i} k={c.role} v={[c.name, c.phone, c.email].filter(Boolean).join(", ")} />)}
          </Summary>
          <Summary title="Grundsetup">
            <Row k="Paket" v={pkg ? `${pkg.name} (${priceOf(pkg)})` : "Individuelles Angebot"} />
            {pkg && fundNotes(pkg).length > 0 && <Row k="Subvention" v={fundNotes(pkg).join(". ")} />}
            <Row k="Perspektiven / Sprecher" v={`${perspectives} / ${speakers}`} />
          </Summary>
          {fundTable}
          <Summary title="Add-ons">
            {selectedAddons.length === 0 && <p className="text-neutral-400">Keine</p>}
            {selectedAddons.map((c) => (
              <Row key={c} k={allAddons.find((a) => a.code === c)?.name ?? c} v={days.filter((d) => booked[c]?.includes(d.key)).map((d) => fmtDate(d.date)).join(", ")} />
            ))}
          </Summary>
          {hasLedStep && (
            <Summary title="LED-Wand">
              <Row k="Wand" v={{ VON_UNS: t.ende_led_von_uns, KUNDE: t.ende_led_vom_kunden, KEINE: t.ende_led_keine, "": "–" }[ledSource]} />
              {playout && <Row k="Inhalt" v={playout.name} />}
              {wallFromUs && (
                <>
                  <Row k="Anzahl / Größe" v={`${led.count} × ${led.size}`} />
                  <Row k="Platzierung" v={led.placements.map((p) => LED_PLACEMENTS[p]).join(", ")} />
                  <Row k="Eigenes Ständerwerk" v={led.hasMount ? `${led.mountInfo || "Ja"} (Hinweis bestätigt)` : "Nein"} />
                </>
              )}
            </Summary>
          )}
          {submitError && <p className="text-red-400">{submitError}</p>}
        </section>
      )}

      <div className="mt-10 flex justify-between">
        <button type="button" className="btn-ghost" onClick={() => goBackTo(step - 1)} disabled={step === 0}>Zurück</button>
        {stepId === "ENDE" ? (
          <button type="button" className="btn-primary" onClick={submit} disabled={submitting}>{submitting ? "Wird gesendet …" : t.ende_senden}</button>
        ) : (
          <button type="button" className="btn-primary" onClick={next}>Weiter</button>
        )}
      </div>
    </div>
    </>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

function Block({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4 rounded-xl border border-neutral-700 p-4">
      <h3 className="font-semibold">{title}</h3>
      {text && <p className="whitespace-pre-line text-sm text-neutral-400">{text}</p>}
      {children}
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-sm text-neutral-400">{label}</span>
        {children}
      </label>
      {error && <p className="mt-1 text-sm text-red-400">{error}</p>}
    </div>
  );
}

function Chip({ active, onClick, children, small, color }: { active?: boolean; onClick: () => void; children: React.ReactNode; small?: boolean; color?: string }) {
  const glow = active && color ? { backgroundColor: color, borderColor: color, color: textOn(color), boxShadow: `0 0 18px ${color}99` } : undefined;
  return (
    <button
      type="button"
      onClick={onClick}
      style={glow}
      className={`rounded-full border ${small ? "px-3 py-1 text-xs" : "px-4 py-2 text-sm"} transition ${active ? "border-amber-500 bg-amber-500 font-semibold text-black" : "border-neutral-600 text-neutral-300 hover:border-neutral-400"}`}
    >
      {children}
    </button>
  );
}

function Intro({ text }: { text: string }) {
  return text ? <p className="whitespace-pre-line text-neutral-400">{text}</p> : null;
}

function Choice({ active, disabled, title, sub, onClick }: { active: boolean; disabled?: boolean; title: string; sub?: string | null; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-xl border p-4 text-left transition ${disabled ? "cursor-not-allowed border-neutral-800 opacity-40" : active ? "border-amber-500 bg-amber-500/10" : "border-neutral-700 hover:border-neutral-500"}`}
    >
      <span className="flex items-center gap-2 font-semibold">
        <span className={`inline-block size-4 shrink-0 rounded-full border-2 ${active ? "border-amber-500 bg-amber-500" : "border-neutral-500"}`} />
        {title}
      </span>
      {sub && <span className="mt-1 block pl-6 text-sm text-neutral-400">{sub}</span>}
    </button>
  );
}

function Summary({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-neutral-700 p-4">
      <h3 className="mb-2 font-semibold">{title}</h3>
      <dl className="space-y-1 text-sm">{children}</dl>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[160px_1fr] gap-2">
      <dt className="text-neutral-500">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function RuleBanner({ rules, note }: { rules: ReturnType<typeof evaluateRules>; note: string }) {
  if (!rules.hits.length) return null;
  return (
    <div className={`rounded-xl border p-4 text-sm ${rules.customOffer ? "border-sky-600 bg-sky-950/40 text-sky-100" : "border-amber-700 bg-amber-950/30 text-amber-100"}`}>
      {rules.customOffer && <p className="mb-1 font-semibold text-sky-300">Individuelles Angebot</p>}
      <ul className="list-disc space-y-1 pl-5">{rules.messages.map((m) => <li key={m}>{m}</li>)}</ul>
      {rules.customOffer && <p className="mt-2 text-sky-200">{note}</p>}
    </div>
  );
}
