import { z } from "zod";

// Rechnungsanschrift und Kontakte einer Anfrage. contact* an der Anfrage ist der Ansprechpartner vor Ort.

/** Auswahl „Sonstiges“ bei weiteren Kontakten: Der Kunde schreibt die Aufgabe selbst dazu. */
export const OTHER_ROLE = "Sonstiges";
export const MAX_CONTACTS = 10;

const text = (msg: string) => z.string().trim().min(1, msg).max(200, "Bitte kürzer fassen");
export const phoneField = z.string().trim().max(60, "Bitte kürzer fassen").refine((v) => v.replace(/\D/g, "").length >= 5, "Bitte Telefonnummer angeben");
export const emailField = z.string().trim().max(200, "Bitte kürzer fassen").email("Bitte gültige E-Mail angeben");

export const billingFields = {
  billingName: text("Bitte Rechnungsempfänger angeben"),
  billingStreet: text("Bitte Straße und Hausnummer angeben"),
  billingZip: text("Bitte PLZ angeben"),
  billingCity: text("Bitte Ort angeben"),
  billingCountry: text("Bitte Land angeben"),
  vatId: z.string().default("").transform((v) => v.toUpperCase().replace(/[\s.-]/g, "")).refine((v) => !v || /^[A-Z]{2}[A-Z0-9+*]{2,14}$/.test(v), "Bitte mit Länderkürzel angeben, z. B. DE123456789"),
  billingContactName: text("Bitte Ansprechpartner angeben"),
  billingContactEmail: emailField,
  billingContactPhone: phoneField,
};

export const extraContactSchema = z.object({
  role: text("Bitte Aufgabe wählen"),
  name: text("Bitte Namen angeben"),
  phone: phoneField,
  email: emailField.or(z.literal("")).default(""),
});
export type ExtraContact = z.infer<typeof extraContactSchema>;

/** Gespeicherte weitere Kontakte (Json) als Liste. */
export const readContacts = (v: unknown): ExtraContact[] => (Array.isArray(v) ? (v as ExtraContact[]) : []);

/** Eine Aufgabe je Zeile aus den Buchungstexten. */
export const roleList = (lines: string) => [...new Set(lines.split("\n").map((x) => x.trim()).filter((x) => x && x !== OTHER_ROLE))];

type Billing = {
  organizer: string; contactName: string;
  billingName: string | null; billingStreet: string | null; billingZip: string | null; billingCity: string | null; billingCountry: string | null; billingContactName: string | null;
  organizerRef?: { name: string; contactName: string | null; street: string | null; zip: string | null; city: string | null; country: string | null } | null;
};
const lines = (l: (string | null)[]) => l.filter((x): x is string => !!x);

/** Anschrift für Angebote, Rechnungen und Dokumente: Rechnungsanschrift am Job, sonst Stammdaten, sonst nur die Namen. */
export function recipientOf(b: Billing): string[] {
  const place = (zip: string | null, city: string | null) => [zip, city].filter(Boolean).join(" ");
  if (b.billingStreet || b.billingCity) return lines([b.billingName || b.organizer, b.billingContactName, b.billingStreet, place(b.billingZip, b.billingCity), b.billingCountry === "Deutschland" ? null : b.billingCountry]);
  const org = b.organizerRef;
  return org ? lines([org.name, org.contactName, org.street, place(org.zip, org.city), org.country]) : [b.organizer, b.contactName];
}
