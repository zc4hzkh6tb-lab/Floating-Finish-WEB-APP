"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdImage } from "@/components/AdImage";
import { AD_MATERIAL, AD_MEDIA, AD_OFTEN, AD_PLACES, AD_WHEN, adDates, adPriceLine, tooLong, type AdEvent, type AdSlotView } from "@/lib/ads";
import { textOn } from "@/lib/color";

const STEPS = ["Werbeflächen", "Was und wann", "Kontakt"];
type Pick = { media: string; seconds: string; often: string; note: string };
const EMPTY = { content: "", material: "", materialUrl: "", company: "", contactName: "", email: "", phone: "", website: "", budget: "", message: "", dateFrom: "", dateTo: "", fax: "" };
type Values = typeof EMPTY;

function F({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="mb-1 block text-sm text-neutral-400">{label}</span>{children}</label>;
}

/** Auswahl mit Knöpfen, genau eine Antwort. */
function Choice({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div role="group" aria-label={label}>
      <span className="mb-2 block text-sm text-neutral-400">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`rounded-full border px-4 py-2 text-sm ${value === k ? "border-amber-500 bg-amber-500 font-semibold text-black" : "border-neutral-600 text-neutral-300 hover:border-neutral-400"}`}>{l}</button>)}
      </div>
    </div>
  );
}

const Box = ({ children }: { children: React.ReactNode }) => <section className="space-y-4 rounded-xl border border-neutral-700 p-4">{children}</section>;

export function AdForm({ title, intro, slots, events }: { title: string; intro: string; slots: AdSlotView[]; events: AdEvent[] }) {
  const router = useRouter();
  const top = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [when, setWhen] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [v, setV] = useState<Values>(EMPTY);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => setErr(""), [picks, when, chosen, v]); // Hinweis verschwindet, sobald etwas geändert wird

  const picked = slots.filter((s) => picks[s.id]);
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const setPick = (id: string, part: Partial<Pick>) => setPicks((p) => ({ ...p, [id]: { ...p[id], ...part } }));
  const toggle = (s: AdSlotView) => setPicks((p) => {
    const next = { ...p };
    if (next[s.id]) delete next[s.id];
    else next[s.id] = { media: s.media.length === 1 ? s.media[0] : "", seconds: "", often: "", note: "" };
    return next;
  });
  const go = (n: number) => { setErr(""); setStep(n); top.current?.scrollIntoView(); };

  /** Was in diesem Schritt noch fehlt. Dieselben Regeln prüft der Server noch einmal. */
  function missing(n: number) {
    if (n === 0) return picked.length ? "" : "Bitte wähle mindestens eine Werbefläche aus.";
    if (n === 1) {
      const open = picked.find((s) => !picks[s.id].media || (s.askOften && !picks[s.id].often));
      if (open) return !picks[open.id].media ? `Bitte bei „${open.name}“ angeben, was laufen soll.` : `Bitte bei „${open.name}“ angeben, wie oft.`;
      if (!v.content.trim()) return "Bitte beschreibe kurz, was gezeigt werden soll.";
      if (!v.material) return "Bitte gib an, ob dein Material schon fertig ist.";
      if (!when) return "Bitte gib an, wann die Werbung laufen soll.";
      if (when === "TERMINE" && !chosen.length) return "Bitte wähle mindestens eine Veranstaltung aus.";
      if (when === "ZEITRAUM" && !v.dateFrom) return "Bitte gib an, ab wann die Werbung laufen soll.";
      if (when === "ZEITRAUM" && v.dateTo && v.dateTo < v.dateFrom) return "Das Ende liegt vor dem Anfang. Bitte prüfe den Zeitraum.";
    }
    return "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const m = missing(step);
    if (m) return setErr(m);
    if (step < 2) return go(step + 1);
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/werbeanfrage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...v, whenMode: when, eventIds: chosen, slots: picked.map((s) => { const p = picks[s.id]; return { id: s.id, media: p.media, seconds: Number(p.seconds) || null, often: p.often || null, note: p.note }; }) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error);
      router.push(`/werbung/danke?nr=${json.number}`);
    } catch (e) {
      setErr((e instanceof Error && !(e instanceof TypeError) && e.message) || "Das Senden hat nicht geklappt. Bitte versuche es noch einmal.");
      setBusy(false);
    }
  }

  if (!slots.length) return <div className="py-16 text-center"><h1 className="text-2xl font-bold">{title}</h1><p className="mt-3 text-neutral-400">Gerade sind keine Werbeflächen verfügbar.</p></div>;

  return (
    <form onSubmit={submit} ref={top} className="scroll-mt-4">
      <ol className="mb-6 flex flex-wrap gap-2 text-sm">
        {STEPS.map((s, i) => <li key={s} aria-current={i === step ? "step" : undefined} className={`rounded-full px-3 py-1 ${i === step ? "bg-amber-500 font-semibold text-black" : i < step ? "bg-neutral-700 text-neutral-200" : "bg-neutral-800 text-neutral-500"}`}>{i + 1}. {s}</li>)}
      </ol>

      {step === 0 && (
        <>
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          <p className="mt-2 mb-6 whitespace-pre-line text-neutral-400">{intro}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {slots.map((s) => {
              const on = !!picks[s.id];
              return (
                <label key={s.id} className={`flex cursor-pointer flex-col overflow-hidden rounded-xl border transition focus-within:ring-2 focus-within:ring-amber-500 ${on ? "border-amber-500 bg-amber-500/5" : "border-neutral-700 hover:border-neutral-500"}`}>
                  <AdImage slot={s} />
                  <span className="flex flex-1 flex-col p-4">
                    <span className="flex items-center gap-3"><input type="checkbox" checked={on} onChange={() => toggle(s)} className="size-5 shrink-0 accent-amber-500" /><span className="font-semibold">{s.name}</span></span>
                    <span className="mt-2 mb-3 block text-sm text-neutral-400">{s.text}</span>
                    <span className="mt-auto flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="rounded bg-neutral-800 px-2 py-0.5 text-xs text-neutral-300">{AD_PLACES[s.place]}</span>
                      <span className="text-right text-neutral-300">{adPriceLine(s)}</span>
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {slots.some((s) => s.priceFrom != null) && <p className="mt-4 text-xs text-neutral-500">Alle Preise zzgl. MwSt.</p>}
        </>
      )}

      {step === 1 && (
        <div className="space-y-6">
          <h1 className="text-2xl font-bold">Was soll laufen, und wann?</h1>
          {picked.map((s) => {
            const p = picks[s.id];
            return (
              <Box key={s.id}>
                <div className="flex items-baseline justify-between gap-3"><h2 className="font-semibold">{s.name}</h2><button type="button" onClick={() => (picked.length > 1 ? toggle(s) : go(0))} className="shrink-0 py-1 text-sm text-neutral-400 hover:text-white">{picked.length > 1 ? "entfernen" : "ändern"}</button></div>
                {s.media.length > 1
                  ? <Choice label="Was soll laufen?" options={s.media.map((m) => [m, AD_MEDIA[m]])} value={p.media} onChange={(media) => setPick(s.id, { media })} />
                  : <p className="text-sm text-neutral-400">Hier läuft: {AD_MEDIA[s.media[0]]}{s.media[0] === "BILD" && s.maxSeconds ? `, bis zu ${s.maxSeconds} Sekunden` : ""}</p>}
                {p.media === "VIDEO" && (
                  <div>
                    <F label={`Wie lang ist das Video, in Sekunden?${s.maxSeconds ? ` (höchstens ${s.maxSeconds})` : ""}`} className="max-w-xs"><input className="input" type="number" inputMode="numeric" min={1} max={3600} step={1} value={p.seconds} onChange={(e) => setPick(s.id, { seconds: e.target.value })} placeholder="leer lassen, wenn noch offen" /></F>
                    {tooLong({ media: p.media, seconds: Number(p.seconds), maxSeconds: s.maxSeconds }) && <p className="mt-2 text-sm text-amber-300">Das ist länger als {s.maxSeconds} Sekunden. Du kannst trotzdem anfragen, wir melden uns dazu.</p>}
                  </div>
                )}
                {s.askOften && <Choice label="Wie oft?" options={Object.entries(AD_OFTEN)} value={p.often} onChange={(often) => setPick(s.id, { often })} />}
                <F label="Wünsche dazu (optional)"><input className="input" maxLength={300} value={p.note} onChange={(e) => setPick(s.id, { note: e.target.value })} placeholder="Zum Beispiel eine bestimmte Klasse oder Uhrzeit" /></F>
              </Box>
            );
          })}
          <Box>
            <h2 className="font-semibold">Inhalt</h2>
            <F label="Was soll gezeigt oder gesagt werden?"><textarea className="input" rows={3} maxLength={2000} value={v.content} onChange={set("content")} placeholder="Firma, Produkt oder Aktion, für die du werben möchtest" /></F>
            <Choice label="Gibt es schon fertiges Material?" options={Object.entries(AD_MATERIAL)} value={v.material} onChange={(material) => setV((x) => ({ ...x, material }))} />
            {v.material && v.material !== "FEHLT" && <F label="Link zum Material (optional)"><input className="input" maxLength={500} value={v.materialUrl} onChange={set("materialUrl")} placeholder="Zum Beispiel Dropbox, WeTransfer oder deine Website" /></F>}
          </Box>
          <Box>
            <h2 className="font-semibold">Zeitraum</h2>
            <Choice label="Wann soll die Werbung laufen?" options={Object.entries(AD_WHEN).filter(([k]) => k !== "TERMINE" || events.length)} value={when} onChange={setWhen} />
            {when === "TERMINE" && (
              <ul className="max-h-96 divide-y divide-neutral-800 overflow-y-auto rounded-lg border border-neutral-800">
                {events.map((e) => (
                  <li key={e.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-neutral-900">
                      <input type="checkbox" checked={chosen.includes(e.id)} onChange={() => setChosen((c) => (c.includes(e.id) ? c.filter((x) => x !== e.id) : [...c, e.id]))} className="size-5 shrink-0 accent-amber-500" />
                      <span className="min-w-0 flex-1"><span className="font-medium">{e.name}</span><span className="block text-neutral-400">{adDates(e.date, e.endDate)}, {e.place}</span></span>
                      <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ backgroundColor: e.color, color: textOn(e.color) }}>{e.series}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {when === "ZEITRAUM" && <div className="grid gap-4 sm:grid-cols-2"><F label="Von"><input className="input" type="date" value={v.dateFrom} onChange={set("dateFrom")} /></F><F label="Bis (optional)"><input className="input" type="date" min={v.dateFrom} value={v.dateTo} onChange={set("dateTo")} /></F></div>}
          </Box>
          {picked.some((s) => s.place === "LIVESTREAM" && !s.media.includes("VIDEO")) && <p className="rounded-xl border border-sky-700 bg-sky-950 p-4 text-sm text-sky-100"><b className="text-sky-300">Gut zu wissen:</b> Fertige Werbevideos dürfen wir im YouTube-Livestream nicht einbauen, das erlaubt YouTube nicht.{slots.some((s) => s.media.includes("VIDEO")) && ` Videos laufen bei: ${slots.filter((s) => s.media.includes("VIDEO")).map((s) => s.name).join(", ")}.`}</p>}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <div><h1 className="text-2xl font-bold">Wer bist du?</h1><p className="mt-1 text-neutral-400">Wir melden uns mit einem Angebot. Verbindlich ist noch nichts.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <F label="Firma"><input className="input" required maxLength={200} autoComplete="organization" value={v.company} onChange={set("company")} /></F>
            <F label="Ansprechpartner"><input className="input" required maxLength={200} autoComplete="name" value={v.contactName} onChange={set("contactName")} /></F>
            <F label="E-Mail"><input className="input" type="email" required maxLength={200} autoComplete="email" value={v.email} onChange={set("email")} /></F>
            <F label="Telefon (optional)"><input className="input" type="tel" maxLength={60} autoComplete="tel" value={v.phone} onChange={set("phone")} /></F>
            <F label="Website (optional)"><input className="input" maxLength={300} value={v.website} onChange={set("website")} /></F>
            <F label="Budget (optional)"><input className="input" maxLength={200} value={v.budget} onChange={set("budget")} placeholder="Ungefähr reicht" /></F>
          </div>
          <F label="Was sollten wir noch wissen? (optional)"><textarea className="input" rows={3} maxLength={3000} value={v.message} onChange={set("message")} /></F>
          <div aria-hidden className="absolute -left-[9999px]"><label>Fax<input tabIndex={-1} autoComplete="off" value={v.fax} onChange={set("fax")} /></label></div>
          <Box>
            <h2 className="font-semibold">Deine Auswahl</h2>
            <ul className="divide-y divide-neutral-800 text-sm">
              {picked.map((s) => { const p = picks[s.id]; return <li key={s.id} className="flex flex-wrap justify-between gap-x-4 py-2"><span>{s.name}<span className="block text-neutral-400">{[AD_MEDIA[p.media], p.media === "VIDEO" && p.seconds && `${p.seconds} Sekunden`, s.askOften && AD_OFTEN[p.often]].filter(Boolean).join(", ")}</span></span><span className="text-neutral-400">{adPriceLine(s)}</span></li>; })}
              <li className="py-2">{AD_WHEN[when]}<span className="block text-neutral-400">{when === "TERMINE" ? events.filter((e) => chosen.includes(e.id)).map((e) => e.name).join(", ") : when === "ZEITRAUM" ? adDates(v.dateFrom, v.dateTo || null) : ""}</span></li>
            </ul>
          </Box>
          <p className="text-xs text-neutral-500">Deine Angaben nutzen wir nur, um deine Anfrage zu bearbeiten.</p>
        </div>
      )}

      {/* bleibt unten im Bild, damit man nach dem Auswählen nicht scrollen muss */}
      <div className="sticky bottom-0 z-10 mt-8 border-t border-neutral-800 py-3" style={{ background: "var(--ff-bg)" }}>
        {err && <p role="alert" className="mb-2 text-sm text-red-400">{err}</p>}
        <div className="flex items-center justify-between gap-3">
          {step > 0 ? <button type="button" onClick={() => go(step - 1)} className="btn-ghost">Zurück</button> : <span className="text-sm text-neutral-400" aria-live="polite">{picked.length === 0 ? "Noch nichts ausgewählt" : picked.length === 1 ? "1 Fläche ausgewählt" : `${picked.length} Flächen ausgewählt`}</span>}
          <button className="btn-primary" disabled={busy}>{step < 2 ? "Weiter" : busy ? "Wird gesendet …" : "Anfrage senden"}</button>
        </div>
      </div>
    </form>
  );
}
