"use client";

import { useEffect, useRef, useState } from "react";
import type { DamageChoices } from "@/lib/damage";
import { findDevice, reportDamage } from "@/app/damage-actions";
import { PhotoInput } from "./PhotoInput";

const localValue = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** Was, wie, wann, wo und Foto. Auch zum Ergänzen einer vorhandenen Meldung. */
export function DamageFacts({ value }: { value?: { text: string; cause: string | null; place: string | null; happenedAt: string | null } }) {
  // Uhrzeit des Handys, deshalb erst im Browser vorbelegen
  const [when, setWhen] = useState("");
  const [now, setNow] = useState("");
  useEffect(() => {
    setNow(localValue(new Date()));
    setWhen(localValue(value?.happenedAt ? new Date(value.happenedAt) : new Date()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const iso = when && !Number.isNaN(+new Date(when)) ? new Date(when).toISOString() : "";
  return (
    <>
      <label className="block text-sm">Was ist passiert?
        <textarea name="text" rows={3} required defaultValue={value?.text} className="input mt-1" placeholder="z. B. Stecker abgebrochen, Display gesprungen …" />
      </label>
      <label className="block text-sm">Wie ist es passiert? <span className="text-neutral-500">(wenn bekannt)</span>
        <textarea name="cause" rows={2} defaultValue={value?.cause ?? ""} className="input mt-1" placeholder="z. B. Stativ umgekippt, beim Verladen heruntergefallen …" />
      </label>
      <label className="block text-sm">Wann ist es passiert?
        <input type="datetime-local" value={when} max={now} onChange={(e) => setWhen(e.target.value)} className="input mt-1 [color-scheme:dark]" />
        <input type="hidden" name="happenedAt" value={iso} />
      </label>
      <label className="block text-sm">Wo ist es passiert? <span className="text-neutral-500">(optional)</span>
        <input name="place" defaultValue={value?.place ?? ""} className="input mt-1" placeholder="z. B. Erdwall, Regie, Transporter, Lager" />
      </label>
      <PhotoInput />
    </>
  );
}

/** Einzelne Kollegen für diesen Fall zusätzlich informieren, wie CC bei einer E-Mail. */
export function DamageCc({ people }: { people: { id: string; name: string }[] }) {
  const [ids, setIds] = useState<string[]>([]);
  const rest = people.filter((p) => !ids.includes(p.id));
  if (!people.length) return null;
  return (
    <div className="space-y-2 text-sm">
      <label className="block">Zusätzlich informieren <span className="text-neutral-500">(optional)</span>
        <select value="" onChange={(e) => { if (e.target.value) setIds([...ids, e.target.value]); }} className="input mt-1">
          <option value="">＋ Person auswählen</option>
          {rest.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      {ids.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {ids.map((id) => {
            const name = people.find((p) => p.id === id)?.name;
            return (
              <span key={id} className="flex items-center gap-1 rounded-full bg-neutral-800 pl-3">
                <input type="hidden" name="cc" value={id} />{name}
                <button type="button" onClick={() => setIds(ids.filter((x) => x !== id))} aria-label={`${name} entfernen`} className="ff-tap px-3 py-1.5 text-neutral-400">×</button>
              </span>
            );
          })}
        </div>
      )}
      <p className="text-xs text-neutral-500">Die zuständigen Leute bekommen die Meldung automatisch.</p>
    </div>
  );
}

/** Meldeformular für Team-App und Backoffice. */
export function DamageForm({ articles, jobs, people, job: initialJob = "", from }: DamageChoices & { job?: string; from: "app" | "backoffice" }) {
  const [job, setJob] = useState(initialJob);
  const [articleId, setArticleId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [cam, setCam] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  const article = articles.find((a) => a.id === articleId);
  const pick = (a: string, u = "") => { setArticleId(a); setUnitId(u); setQ(""); setMsg(""); setCam(false); };

  useEffect(() => {
    if (!cam) return;
    let stop: (() => void) | undefined;
    let ended = false;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const c = await new BrowserMultiFormatReader().decodeFromConstraints({ video: { facingMode: "environment" } }, video.current!, async (res) => {
          if (!res || ended) return;
          ended = true;
          const hit = await findDevice(res.getText()).catch(() => null);
          if (hit && articles.some((a) => a.id === hit.articleId)) pick(hit.articleId, hit.unitId ?? "");
          else { setMsg(`Unbekannter Code: ${res.getText()}`); setCam(false); }
        });
        if (ended) c.stop();
        else stop = () => c.stop();
      } catch {
        setMsg("Kamera nicht verfügbar. Bitte Zugriff erlauben oder das Gerät suchen.");
        setCam(false);
      }
    })();
    return () => { ended = true; stop?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cam]);

  const inJob = new Set(jobs.find((j) => j.id === job)?.articleIds);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  // Treffer in Name, Artikelnummer oder Gerätekennung; Material des Jobs steht oben
  const hits = articles
    .flatMap((a) => {
      const base = `${a.number ?? ""} ${a.name}`.toLowerCase();
      if (words.every((w) => base.includes(w))) return [{ a, unit: undefined as (typeof a.units)[number] | undefined }];
      return a.units.filter((u) => words.every((w) => `${base} ${u.label.toLowerCase()}`.includes(w))).map((unit) => ({ a, unit: unit as (typeof a.units)[number] | undefined }));
    })
    .sort((x, y) => Number(inJob.has(y.a.id)) - Number(inJob.has(x.a.id)));

  return (
    <form action={reportDamage} onSubmit={(e) => { if (!articleId) { e.preventDefault(); setMsg("Bitte zuerst das Gerät auswählen."); } }} className="space-y-3">
      <input type="hidden" name="from" value={from} />
      <input type="hidden" name="articleId" value={articleId} />
      <label className="block text-sm">Job
        <select name="bookingId" value={job} onChange={(e) => setJob(e.target.value)} className="input mt-1">
          <option value="">– ohne Job (im Lager) –</option>
          {jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
        </select>
      </label>

      <div className="space-y-2 text-sm">
        <span>Welches Gerät?</span>
        {article ? (
          <>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/60 px-3 py-2">
              <span className="font-semibold">{article.name}</span>
              <button type="button" onClick={() => pick("")} className="ff-tap shrink-0 text-xs text-amber-400">ändern</button>
            </div>
            {article.units.length > 0 ? (
              <label className="block">Inventar- oder Seriennummer
                <select name="unitId" value={unitId} onChange={(e) => setUnitId(e.target.value)} className="input mt-1">
                  <option value="">– weiß ich nicht –</option>
                  {article.units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
                </select>
              </label>
            ) : (
              <label className="block">Wie viele sind beschädigt?
                <input name="quantity" type="number" min={1} defaultValue={1} className="input mt-1" />
              </label>
            )}
          </>
        ) : (
          <>
            <div className="flex gap-2">
              <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (hits.length === 1) pick(hits[0].a.id, hits[0].unit?.id); } }} aria-label="Gerät suchen" placeholder="Name, Inventar- oder Seriennummer" className="input flex-1" />
              <button type="button" onClick={() => { setMsg(""); setCam((c) => !c); }} className="btn-ghost shrink-0 !py-1.5">{cam ? "Kamera aus" : "📷 Scannen"}</button>
            </div>
            {cam && <video ref={video} className="aspect-video w-full rounded-lg bg-black object-cover" muted playsInline />}
            <div className="max-h-56 divide-y divide-neutral-800 overflow-y-auto rounded-lg border border-neutral-800">
              {hits.slice(0, 60).map(({ a, unit }) => (
                <button key={unit?.id ?? a.id} type="button" onClick={() => pick(a.id, unit?.id)} className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-neutral-800">
                  <span>{a.name}{unit && <span className="text-neutral-400"> · {unit.label}</span>}</span>
                  {inJob.has(a.id) && <span className="shrink-0 text-xs text-amber-400">im Job</span>}
                </button>
              ))}
              {hits.length === 0 && <p className="px-3 py-2.5 text-neutral-500">Nichts gefunden.</p>}
              {hits.length > 60 && <p className="px-3 py-2.5 text-neutral-500">{hits.length - 60} weitere, bitte suchen.</p>}
            </div>
          </>
        )}
        {msg && <p role="alert" className="rounded-lg bg-red-600/20 px-3 py-2 text-red-400">{msg}</p>}
      </div>

      <DamageFacts />
      <DamageCc people={people} />
      <button className="btn-primary w-full">Meldung absenden</button>
    </form>
  );
}
