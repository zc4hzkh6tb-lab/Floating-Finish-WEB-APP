// Liest Eingangsrechnungen mit festen Regeln aus (keine KI):
// 1. XRechnung (XML, UBL oder CII)  2. ZUGFeRD/Factur-X (XML im PDF)  3. Text im PDF nach Mustern, nur als Vorschlag.
import { XMLParser } from "fast-xml-parser";
import { getDocumentProxy } from "unpdf";

export type ParsedLine = { name: string; quantity: number; net: number; vatRate: number };
export type Parsed = {
  supplierName?: string;
  vatId?: string;
  street?: string;
  zip?: string;
  city?: string;
  country?: string;
  email?: string;
  phone?: string;
  iban?: string;
  invoiceNo?: string;
  date?: string; // JJJJ-MM-TT
  dueDate?: string;
  net?: number; // Gutschrift negativ
  vat?: number;
  lines: ParsedLine[];
  hints: string[];
};
export type ReadResult = { source: "HAND" | "XRECHNUNG" | "ZUGFERD" | "TEXT"; data: Parsed };
/** Bekannte Angaben: Lieferanten aus den Kontakten und die eigene Firma (steht als Empfänger auf jeder Rechnung). */
export type Known = { suppliers: { name: string; vatId: string | null; iban: string | null }[]; own: { name: string; text: string } };

export const round2 = (n: number) => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;
export const compact = (s: string | null | undefined) => (s ?? "").replace(/[^a-z0-9]/gi, "").toUpperCase();
const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

// ---------- XML ----------
type Node = unknown;
const list = (v: Node): Node[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
/** Erster Treffer entlang des Pfads; Listen werden durchsucht. */
function at(n: Node, path: string): Node {
  let cur: Node[] = [n];
  for (const key of path.split("."))
    cur = cur.flatMap((x) => (x && typeof x === "object" ? list((x as Record<string, Node>)[key]) : []));
  return cur[0];
}
const all = (n: Node, path: string): Node[] => {
  const i = path.lastIndexOf(".");
  return i < 0 ? list((n as Record<string, Node>)?.[path]) : all(at(n, path.slice(0, i)), path.slice(i + 1));
};
function text(n: Node, path = ""): string | undefined {
  const v = path ? at(n, path) : n;
  const s = v && typeof v === "object" ? (v as Record<string, Node>)["#text"] : v;
  return s == null || String(s).trim() === "" ? undefined : String(s).trim();
}
const num = (n: Node, path = "") => {
  const v = Number(text(n, path) ?? NaN);
  return Number.isFinite(v) ? v : undefined;
};
const isDay = (s: string) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const day = (s?: string) => {
  const m = s?.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  const d = m && `${m[1]}-${m[2]}-${m[3]}`;
  return d && isDay(d) ? d : undefined;
};

const decode = (buf: Uint8Array) => {
  const head = new TextDecoder("latin1").decode(buf.subarray(0, 200));
  const enc = buf[0] === 0xff && buf[1] === 0xfe ? "utf-16le" : buf[0] === 0xfe && buf[1] === 0xff ? "utf-16be" : head.match(/encoding=["']([\w-]+)["']/i)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(enc).decode(buf);
  } catch {
    return new TextDecoder().decode(buf);
  }
};

/** Codes für Gutschriften des Lieferanten. 389 (Selbstabrechnung) ist eine normale Rechnung. */
const CREDIT = new Set(["381", "81", "83", "261", "308", "396", "532"]);

export function parseXml(xml: string): Parsed | null {
  // Eigene Entitäten braucht keine E-Rechnung, sie wären nur ein Angriffsweg
  if (/<!(DOCTYPE|ENTITY)/i.test(xml)) return null;
  let doc: Node;
  try {
    doc = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, parseTagValue: false, parseAttributeValue: false }).parse(xml);
  } catch {
    return null;
  }
  const ubl = at(doc, "Invoice") ?? at(doc, "CreditNote");
  const cii = at(doc, "CrossIndustryInvoice");
  return ubl ? fromUbl(ubl, !!at(doc, "CreditNote")) : cii ? fromCii(cii) : null;
}

function fromUbl(d: Node, creditNote: boolean): Parsed {
  const p = at(d, "AccountingSupplierParty.Party");
  const tax = all(p, "PartyTaxScheme");
  const vatId = text(tax.find((t) => text(t, "TaxScheme.ID") === "VAT"), "CompanyID");
  return finish({
    credit: creditNote || CREDIT.has(text(d, "InvoiceTypeCode") ?? ""),
    currency: text(d, "DocumentCurrencyCode"),
    prepaid: num(d, "LegalMonetaryTotal.PrepaidAmount"),
    gross: num(d, "LegalMonetaryTotal.TaxInclusiveAmount"),
    data: {
      supplierName: text(p, "PartyLegalEntity.RegistrationName") ?? text(p, "PartyName.Name"),
      vatId,
      street: text(p, "PostalAddress.StreetName"),
      zip: text(p, "PostalAddress.PostalZone"),
      city: text(p, "PostalAddress.CityName"),
      country: text(p, "PostalAddress.Country.IdentificationCode"),
      email: text(p, "Contact.ElectronicMail"),
      phone: text(p, "Contact.Telephone"),
      iban: text(d, "PaymentMeans.PayeeFinancialAccount.ID"),
      invoiceNo: text(d, "ID"),
      date: day(text(d, "IssueDate")),
      dueDate: day(text(d, "DueDate") ?? text(d, "PaymentMeans.PaymentDueDate")),
      net: num(d, "LegalMonetaryTotal.TaxExclusiveAmount"),
      vat: num(d, "TaxTotal.TaxAmount"),
      hints: [],
      lines: all(d, creditNote ? "CreditNoteLine" : "InvoiceLine").map((l) => ({
        name: text(l, "Item.Name") ?? text(l, "Item.Description") ?? "Position",
        quantity: num(l, creditNote ? "CreditedQuantity" : "InvoicedQuantity") ?? 1,
        net: num(l, "LineExtensionAmount") ?? 0,
        vatRate: num(l, "Item.ClassifiedTaxCategory.Percent") ?? 0,
      })),
    },
  });
}

function fromCii(d: Node): Parsed {
  const t = at(d, "SupplyChainTradeTransaction");
  const seller = at(t, "ApplicableHeaderTradeAgreement.SellerTradeParty");
  const set = at(t, "ApplicableHeaderTradeSettlement");
  const sum = at(set, "SpecifiedTradeSettlementHeaderMonetarySummation");
  const cur = text(set, "InvoiceCurrencyCode");
  // Der Steuerbetrag kann zusätzlich in Landeswährung stehen
  const taxes = all(sum, "TaxTotalAmount");
  const tax = taxes.find((x) => text(x, "@_currencyID") === cur) ?? taxes[0];
  return finish({
    credit: CREDIT.has(text(d, "ExchangedDocument.TypeCode") ?? ""),
    currency: cur,
    prepaid: num(sum, "TotalPrepaidAmount"),
    gross: num(sum, "GrandTotalAmount"),
    data: {
      supplierName: text(seller, "Name"),
      vatId: text(all(seller, "SpecifiedTaxRegistration").map((r) => at(r, "ID")).find((x) => text(x, "@_schemeID") === "VA")),
      street: text(seller, "PostalTradeAddress.LineOne"),
      zip: text(seller, "PostalTradeAddress.PostcodeCode"),
      city: text(seller, "PostalTradeAddress.CityName"),
      country: text(seller, "PostalTradeAddress.CountryID"),
      email: text(seller, "DefinedTradeContact.EmailURIUniversalCommunication.URIID"),
      phone: text(seller, "DefinedTradeContact.TelephoneUniversalCommunication.CompleteNumber"),
      iban: text(set, "SpecifiedTradeSettlementPaymentMeans.PayeePartyCreditorFinancialAccount.IBANID"),
      invoiceNo: text(d, "ExchangedDocument.ID"),
      date: day(text(d, "ExchangedDocument.IssueDateTime.DateTimeString")),
      dueDate: day(text(set, "SpecifiedTradePaymentTerms.DueDateDateTime.DateTimeString")),
      net: num(sum, "TaxBasisTotalAmount"),
      vat: num(tax),
      hints: [],
      lines: all(t, "IncludedSupplyChainTradeLineItem").flatMap((l) => {
        const net = num(l, "SpecifiedLineTradeSettlement.SpecifiedTradeSettlementLineMonetarySummation.LineTotalAmount");
        return net === undefined ? [] : [{
          name: text(l, "SpecifiedTradeProduct.Name") ?? "Position",
          quantity: num(l, "SpecifiedLineTradeDelivery.BilledQuantity") ?? 1,
          net,
          vatRate: num(l, "SpecifiedLineTradeSettlement.ApplicableTradeTax.RateApplicablePercent") ?? 0,
        }];
      }),
    },
  });
}

/** Summen abgleichen, Gutschriften ins Minus drehen und Auffälliges als Hinweis festhalten. */
function finish({ data: d, credit, currency, prepaid, gross }: { data: Parsed; credit: boolean; currency?: string; prepaid?: number; gross?: number }): Parsed {
  d.vat ??= gross !== undefined && d.net !== undefined ? round2(gross - d.net) : undefined;
  d.net ??= gross !== undefined && d.vat !== undefined ? round2(gross - d.vat) : undefined;
  const sum = round2(d.lines.reduce((n, l) => n + l.net, 0));
  const net = d.net ?? sum;
  const rate = d.lines[0]?.vatRate ?? rateOf(net, d.vat ?? 0);
  if (!d.lines.length) d.lines.push({ name: "Rechnungsbetrag", quantity: 1, net, vatRate: rate });
  else if (Math.abs(net - sum) > 0.01) d.lines.push({ name: net > sum ? "Zuschläge laut Rechnung" : "Nachlässe laut Rechnung", quantity: 1, net: round2(net - sum), vatRate: rate });
  d.net = net;
  d.vat ??= round2(d.lines.reduce((n, l) => n + (l.net * l.vatRate) / 100, 0));
  if (credit) {
    const minus = net > 0 ? -1 : 1;
    d.net *= minus;
    d.vat *= minus;
    d.lines.forEach((l) => (l.net *= minus));
    d.hints.push("Das ist eine Gutschrift, die Beträge zählen als Minus.");
  }
  if (currency && currency !== "EUR") d.hints.push(`Die Rechnung ist in ${currency} ausgestellt. Bitte die Beträge in Euro umrechnen.`);
  if (prepaid) d.hints.push(`Darin sind ${eur(prepaid)} schon als Anzahlung bezahlt. Ist die Anzahlungsrechnung hier auch erfasst, zieh sie als eigene Zeile mit Minus ab.`);
  return d;
}

const RATES = [19, 7, 21, 20, 9, 6, 25, 0];
/** Steuersatz, der zu Netto und Steuer passt. */
const rateOf = (net: number, vat: number) => (net ? RATES.find((r) => Math.abs((net * r) / 100 - vat) <= 0.03) ?? Math.round((vat / net) * 100) : 0);

// ---------- PDF ----------
/** Textzeilen der ersten Seiten, von oben nach unten. Spalten sind durch mehrere Leerzeichen getrennt. */
async function pdfRows(pdf: Awaited<ReturnType<typeof getDocumentProxy>>) {
  const rows: string[] = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 10); n++) {
    const { items } = await (await pdf.getPage(n)).getTextContent();
    const parts = items.flatMap((i) => ("str" in i && i.str.trim() ? [{ s: i.str, x: i.transform[4] as number, y: i.transform[5] as number, w: i.width }] : [])).sort((a, b) => b.y - a.y);
    const lines: (typeof parts)[] = [];
    for (const p of parts) {
      const last = lines.at(-1);
      if (last && Math.abs(last[0].y - p.y) < 3) last.push(p);
      else lines.push([p]);
    }
    for (const l of lines) {
      l.sort((a, b) => a.x - b.x);
      rows.push(l.reduce((s, p, i) => { const gap = i ? p.x - l[i - 1].x - l[i - 1].w : 0; return s + (!i || gap < 1 ? "" : gap > 12 ? "   " : " ") + p.s; }, "").trim());
    }
  }
  return rows;
}

const AMOUNT = /(?<![\d.,])-?(?:\d{1,3}(?:[. ]\d{3})+|\d+),\d{2}(?![.,]?\d)|(?<![\d.,])-?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?![.,]?\d)/g;
const amounts = (s: string) => (s.match(AMOUNT) ?? []).map((a) => Number(/,\d{2}$/.test(a) ? a.replace(/[. ]/g, "").replace(",", ".") : a.replace(/,/g, "")));
const MONTHS = ["jan", "feb", "mär", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"];
const DATE = /(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?!\d)|(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\.?\s(Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)[a-zä]*\.?\s(\d{4})/i;
function findDate(s: string) {
  const m = s.match(DATE);
  if (!m) return undefined;
  const p2 = (x: string | number) => String(x).padStart(2, "0");
  const d = m[1] ? `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${p2(m[2])}-${p2(m[1])}` : m[4] ? `${m[4]}-${m[5]}-${m[6]}` : `${m[9]}-${p2(MONTHS.indexOf(m[8].toLowerCase()) + 1)}-${p2(m[7])}`;
  return isDay(d) ? d : undefined;
}
/** Prüfziffer der IBAN (Modulo 97). */
export function validIban(s: string) {
  const c = compact(s);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(c)) return false;
  let r = 0;
  for (const ch of c.slice(4) + c.slice(0, 4)) for (const d of String(parseInt(ch, 36))) r = (r * 10 + Number(d)) % 97;
  return r === 1;
}
/** Findet IBANs auch mit Leerzeichen und nachfolgendem Text: die längste Folge mit richtiger Prüfziffer gewinnt. */
function findIbans(s: string) {
  return [...s.matchAll(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}/g)].flatMap((m) => {
    const c = compact(m[0]);
    for (let n = Math.min(34, c.length); n >= 15; n--) if (validIban(c.slice(0, n))) return [c.slice(0, n)];
    return [];
  });
}

/** Rechnungsdaten aus dem Text eines normalen PDFs. Alles sind Vorschläge, die ein Mensch prüft. */
export function parseText(rows: string[], known: Known): Parsed {
  const full = rows.join("\n");
  const flat = compact(full);
  const own = compact(known.own.text);
  const d: Parsed = { lines: [], hints: ["Die Angaben sind aus dem Text der Rechnung gelesen. Bitte mit der Rechnung vergleichen."] };

  const label = /(?:Rechnungs?|Beleg|Invoice)\s*-?\s*(?:nummer|nr\.?|no\.?|number|#)\s*[:.]?/i;
  const isNo = (s?: string) => (s && /\d/.test(s) && !DATE.test(s) ? s.replace(/[.,;:]+$/, "") : undefined);
  rows.some((r, i) => {
    const m = r.match(label);
    if (!m) return false;
    const rest = r.slice(m.index! + m[0].length);
    d.invoiceNo = isNo(rest.match(/^\s*([A-Z0-9][\w\-/.]*)/i)?.[1]);
    if (!d.invoiceNo) {
      // Tabellenkopf: Der Wert steht in der Zeile darunter in derselben Spalte
      const col = r.slice(0, m.index!).split(/ {3}/).length - 1;
      d.invoiceNo = isNo(rows[i + 1]?.split(/ {3}/)[col]?.trim().split(" ")[0]);
    }
    return !!d.invoiceNo;
  });

  const near = (re: RegExp) => {
    for (const [i, r] of rows.entries()) {
      const m = r.match(re);
      if (!m) continue;
      const hit = findDate(r.slice(m.index!)) ?? findDate(rows[i + 1] ?? "");
      if (hit) return hit;
    }
  };
  d.date = near(/Rechnungs-?\s?datum|Belegdatum|Invoice date/i) ?? near(/(?<!Liefer|Leistungs|Bestell|Fälligkeits)\bDatum\b|\bDate\b/i) ?? findDate(full);
  d.dueDate = near(/fällig|zahlbar bis|zu zahlen bis|spätestens|due date/i);
  const days = full.match(/(?:innerhalb|binnen)(?: von)? (\d{1,2}) Tagen/i)?.[1] ?? full.match(/(?:Zahlungsziel|zahlbar)\D{0,20}(\d{1,2}) Tage/i)?.[1];
  if (d.dueDate && d.date && d.dueDate < d.date) d.dueDate = undefined;
  if (!d.dueDate && d.date && days) d.dueDate = new Date(Date.parse(d.date) + Number(days) * 864e5).toISOString().slice(0, 10);

  // Beträge: gesucht ist die größte Kombination Netto + Steuer = Brutto mit einem üblichen Steuersatz
  const nums = [...new Set(amounts(full).filter((n) => n > 0))].sort((a, b) => b - a).slice(0, 80);
  const cents = new Set(nums.map((n) => Math.round(n * 100)));
  let found: { net: number; vat: number; rate: number } | undefined;
  for (const g of nums) {
    for (const net of nums) {
      if (net >= g) continue;
      const vat = round2(g - net);
      const rate = RATES.find((r) => r && Math.abs((net * r) / 100 - vat) <= 0.02);
      if (rate && cents.has(Math.round(vat * 100))) { found = { net, vat, rate }; break; }
    }
    if (found) break;
  }
  if (found) Object.assign(d, { net: found.net, vat: found.vat });
  else {
    const total = rows.filter((r) => /(Gesamt|Rechnungs|End|Zahl)-?\s?(betrag|summe)|zu zahlen|\bbrutto\b|\btotal\b|amount due|\bsumme\b/i.test(r)).flatMap(amounts).sort((a, b) => b - a)[0];
    const free = /§\s?19|Kleinunternehmer|§\s?13b|Reverse.Charge|steuerfrei/i.test(full);
    if (total) {
      d.net = free ? total : round2(total / 1.19);
      d.vat = round2(total - d.net);
      d.hints.push(free ? "Rechnung ohne Umsatzsteuer erkannt." : `Netto und Steuer waren nicht eindeutig. Gerechnet ist mit 19 % aus ${eur(total)}.`);
    } else d.hints.push("Der Betrag war nicht eindeutig zu erkennen, bitte eintragen.");
  }
  if (/^\s*(Gutschrift|Rechnungskorrektur|Stornorechnung)\b/im.test(full)) {
    if (d.net) d.net = -Math.abs(d.net);
    if (d.vat) d.vat = -Math.abs(d.vat);
    d.hints.push("Sieht nach einer Gutschrift aus, der Betrag zählt als Minus.");
  }
  if (d.net) d.lines.push({ name: "Rechnungsbetrag", quantity: 1, net: d.net, vatRate: found?.rate ?? rateOf(d.net, d.vat ?? 0) });

  d.iban = findIbans(full).find((i) => !own.includes(i));
  d.vatId = [...full.matchAll(/\b(?:DE ?\d{3} ?\d{3} ?\d{3}|ATU ?\d{8}|NL ?\d{9} ?B ?\d{2}|BE ?[01]\d{3}\.?\d{3}\.?\d{3}|DK ?\d{8}|FR ?\w{2} ?\d{9}|PL ?\d{10}|IT ?\d{11}|LU ?\d{8}|IE ?\d{7}[A-Z]{1,2})\b/g)].map((m) => compact(m[0])).find((v) => !own.includes(v));
  const ownName = compact(known.own.name);
  const hit =
    known.suppliers.find((s) => s.iban && compact(s.iban) === d.iban) ??
    known.suppliers.find((s) => s.vatId && compact(s.vatId) === d.vatId) ??
    known.suppliers.find((s) => compact(s.name).length > 4 && compact(s.name) !== ownName && flat.includes(compact(s.name)));
  if (hit) d.supplierName = hit.name;
  else {
    // Absenderzeile über dem Anschriftenfeld: „Firma · Straße 1 · 12345 Ort“
    for (const r of rows) {
      const parts = r.split(/\s*[·•|∙]\s*|\s+[-–]\s+|,\s+/).map((x) => x.trim()).filter(Boolean);
      const z = parts.findIndex((x) => /^(?:D-?\s?)?\d{5}\s+\p{L}/u.test(x));
      if (z < 1 || compact(parts[0]).includes(ownName || "-")) continue;
      d.supplierName = parts[0].slice(0, 120);
      if (z > 1) d.street = parts[z - 1];
      const m = parts[z].match(/(\d{5})\s+(.+?)(?: {3}|$)/);
      if (m) [d.zip, d.city] = [m[1], m[2]];
      break;
    }
    if (!d.supplierName) d.hints.push("Der Lieferant war nicht zu erkennen, bitte eintragen.");
  }
  return d;
}

/** Liest eine Datei. Klappt das nicht, kommt ein leerer Vorschlag mit Hinweis zurück, nie ein Fehler. */
export async function readInvoice(buf: Uint8Array, mime: string, known: Known): Promise<ReadResult> {
  const empty = (hint: string): ReadResult => ({ source: "HAND", data: { lines: [], hints: [hint] } });
  if (mime.startsWith("image/")) return empty("Aus Fotos liest das Tool keine Daten. Bitte die Angaben eintragen.");
  if (mime === "text/xml") {
    const data = parseXml(decode(buf));
    return data ? { source: "XRECHNUNG", data } : empty("Die XML-Datei ist keine lesbare E-Rechnung. Bitte die Angaben eintragen.");
  }
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buf)); // Kopie, pdf.js übernimmt den Speicher
    for (const [id, f] of (await pdf.getAttachments()) ?? []) {
      if (!/\.xml$/i.test(f.filename)) continue;
      const content = f.content ?? (await pdf.getAttachmentContent(id));
      const data = content && parseXml(decode(content));
      if (data) return { source: "ZUGFERD", data };
    }
    const rows = await pdfRows(pdf);
    if (compact(rows.join("")).length < 30) return empty("Das PDF ist ein Scan ohne Text. Bitte die Angaben eintragen.");
    return { source: "TEXT", data: parseText(rows, known) };
  } catch {
    return empty("Das PDF ließ sich nicht auslesen (beschädigt oder mit Passwort geschützt). Bitte die Angaben eintragen.");
  } finally {
    await pdf?.loadingTask.destroy().catch(() => null);
  }
}
