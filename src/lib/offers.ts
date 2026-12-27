/** Gültig bis einschließlich des angegebenen Tages, deutsche Zeit. */
export function offerExpired(o: { validUntil: Date | null }, now = new Date()) {
  return !!o.validUntil && o.validUntil.toISOString().slice(0, 10) < now.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
}
