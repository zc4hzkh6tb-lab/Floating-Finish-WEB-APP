"use client";

import { useState } from "react";
import { assignVehicle } from "../../vehicle-actions";

type Option = { id: string; name: string; status: "ZUGESAGT" | "OFFEN" | "KEINE" | "ABGESAGT"; blocked: string | null; conflict: string | null };
export type VehicleOption = { id: string; label: string; license: string | null; drivers: Option[] };

const GROUPS: [Option["status"], string][] = [["ZUGESAGT", "Zugesagt"], ["OFFEN", "Angefragt, noch keine Antwort"], ["KEINE", "Für diesen Job nicht angefragt"]];

/** Fahrzeug und Fahrer einplanen. Die Fahrerliste richtet sich nach dem Führerschein, den das Fahrzeug braucht. */
export function VehicleForm({ bookingId, vehicles }: { bookingId: string; vehicles: VehicleOption[] }) {
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? "");
  const [driverId, setDriverId] = useState("");
  const v = vehicles.find((x) => x.id === vehicleId) ?? vehicles[0];
  const ok = v.drivers.filter((d) => !d.blocked);
  const blocked = v.drivers.filter((d) => d.blocked);
  const current = ok.some((d) => d.id === driverId) ? driverId : "";
  return (
    <form action={assignVehicle} className="mt-2 space-y-1 text-sm">
      <input type="hidden" name="id" value={bookingId} />
      <div className="flex flex-wrap gap-2">
        <select name="vehicleId" aria-label="Fahrzeug" value={v.id} onChange={(e) => setVehicleId(e.target.value)} className="input !w-auto">
          {vehicles.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
        <select name="driverId" aria-label="Fahrer" value={current} onChange={(e) => setDriverId(e.target.value)} className="input !w-auto">
          <option value="">Fahrer …</option>
          {GROUPS.map(([s, label]) => {
            const list = ok.filter((d) => d.status === s);
            return list.length > 0 && <optgroup key={s} label={label}>{list.map((d) => <option key={d.id} value={d.id}>{d.name}{d.conflict ? ` ⚠ ${d.conflict}` : ""}</option>)}</optgroup>;
          })}
          {blocked.length > 0 && <optgroup label="Nicht möglich">{blocked.map((d) => <option key={d.id} value={d.id} disabled>{d.name} ({d.blocked})</option>)}</optgroup>}
        </select>
        <button className="btn-ghost">Einplanen</button>
      </div>
      <p className="text-xs text-neutral-500">
        {v.license ? `Benötigt Führerschein ${v.license}.` : "Kein Führerschein beim Fahrzeug hinterlegt, deshalb wird er nicht geprüft."}
        {!ok.some((d) => d.status === "ZUGESAGT") && " Bisher hat niemand Passendes für diesen Job zugesagt."}
      </p>
    </form>
  );
}
