import { ROLE_HELP, ROLE_KIND } from "@/lib/perms";
import { L } from "../ui";

export function RoleFields({ roles, role = "TEAM", accessRoleId, disabled }: { roles: { id: string; name: string }[]; role?: string; accessRoleId?: string | null; disabled?: boolean }) {
  return (
    <>
      <fieldset className="sm:col-span-2" disabled={disabled}>
        <span className="mb-1 block text-xs text-neutral-400">Zugangsart</span>
        <div className="grid gap-2 sm:grid-cols-3">
          {(["TEAM", "PLANUNG", "ADMIN"] as const).map((r) => (
            <label key={r} className="flex cursor-pointer gap-2 rounded-lg border border-neutral-700 p-2 has-[:checked]:border-amber-500 has-[:checked]:bg-amber-500/10">
              <input type="radio" name="role" value={r} defaultChecked={role === r} className="mt-1 accent-amber-500" />
              <span><span className="block text-sm font-semibold">{ROLE_KIND[r]}</span><span className="text-xs text-neutral-400">{ROLE_HELP[r]}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <L label="Rechte-Rolle (nur bei Backoffice)" className="sm:col-span-2">
        <select name="accessRoleId" defaultValue={accessRoleId ?? ""} className="input">
          <option value="">alle Bereiche bearbeiten (keine Einschränkung)</option>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </L>
    </>
  );
}
