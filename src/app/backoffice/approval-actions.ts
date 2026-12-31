"use server";

import { revalidatePath } from "next/cache";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { deserialize, runApproved } from "@/lib/gate";
import * as actions from "./actions";
import * as entity from "./entity-actions";
import * as job from "./job-actions";
import * as veranstalter from "./veranstalter/actions";
import * as termine from "./termine/actions";
import * as dispo from "./dispo/actions";
import * as lager from "./lager-actions";
import * as personal from "./personal/actions";
import * as plaene from "./plaene/actions";
import * as system from "./system-actions";
import * as damage from "../damage-actions";
import * as finance from "./finance-actions";
import * as vehicle from "./vehicle-actions";
import * as show from "./show-actions";
import * as task from "./task-actions";
import * as position from "./position-actions";
import * as calendar from "../calendar-actions";
import * as template from "./vorlagen/actions";
import * as site from "./site-actions";
import * as gear from "./gear-actions";
import * as costing from "./kalkulation/actions";
import * as costs from "./materialkosten/actions";
import * as folder from "./folder-actions";
import * as funding from "./funding-actions";
import * as design from "./design-actions";
import * as purchase from "./purchase-actions";
import * as docs from "./docs-actions";
import * as ads from "./ad-actions";

type Fn = (...a: unknown[]) => Promise<unknown>;
const MODULES: Record<string, Record<string, unknown>> = { actions, ads, entity, job, lager, personal, plaene, system, position, veranstalter, termine, dispo, damage, finance, vehicle, show, task, template, calendar, costing, costs, site, gear, design, docs, folder, funding, purchase };

export async function approveChange(f: FormData) {
  const admin = await requireAdmin();
  const cr = await prisma.changeRequest.findUnique({ where: { id: String(f.get("id")) } });
  if (!cr || cr.status !== "OFFEN") return;
  const [mod, name] = cr.action.split(".");
  const fn = MODULES[mod]?.[name] as Fn | undefined;
  let status: "GENEHMIGT" | "FEHLER" = "GENEHMIGT";
  let note = String(f.get("note") ?? "").trim() || null;
  if (!fn) {
    status = "FEHLER";
    note = "Aktion nicht gefunden";
  } else {
    try {
      await runApproved(() => fn(...deserialize(cr.payload)));
    } catch (e) {
      if (!isRedirectError(e)) {
        status = "FEHLER";
        note = e instanceof Error ? e.message.slice(0, 300) : "Fehler";
      }
    }
  }
  await prisma.changeRequest.update({ where: { id: cr.id }, data: { status, note, decidedBy: admin.name, decidedAt: new Date() } });
  revalidatePath("/backoffice", "layout");
}

export async function rejectChange(f: FormData) {
  const admin = await requireAdmin();
  await prisma.changeRequest.updateMany({
    where: { id: String(f.get("id")), status: "OFFEN" },
    data: { status: "ABGELEHNT", note: String(f.get("note") ?? "").trim() || null, decidedBy: admin.name, decidedAt: new Date() },
  });
  revalidatePath("/backoffice", "layout");
}
