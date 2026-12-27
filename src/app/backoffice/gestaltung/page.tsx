import { requireArea } from "@/lib/gate";
import { prisma } from "@/lib/db";
import { loadStored, type Stored } from "@/lib/designDb";
import { ImageLibrary } from "./ImagePicker";
import { Editor } from "./Editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gestaltung" };

const info = (s: Stored | null) => (s?.at ? `${new Date(s.at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" })} von ${s.by}` : null);

export default async function GestaltungPage() {
  const { level } = await requireArea("buchungstool");
  const [{ base, draft, live, before }, images, packages, categories] = await Promise.all([
    loadStored(),
    prisma.siteImage.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, width: true, height: true, size: true } }),
    prisma.package.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { code: true, name: true } }),
    prisma.addonCategory.findMany({ orderBy: { sortOrder: "asc" }, select: { name: true, addons: { where: { active: true, isLedWall: false }, orderBy: { sortOrder: "asc" }, select: { code: true, name: true } } } }),
  ]);
  const liveDesign = live?.design ?? base;
  return (
    <ImageLibrary initial={images} canUpload={level !== "VIEW"} canDelete={level === "EDIT"}>
      <Editor
        initial={draft?.design ?? liveDesign}
        live={liveDesign}
        before={before?.design ?? null}
        draftRev={draft?.rev ?? 0}
        liveRev={live?.rev ?? 0}
        draftInfo={info(draft)}
        liveInfo={info(live)}
        level={level}
        packages={packages}
        addonGroups={categories.filter((c) => c.addons.length)}
      />
    </ImageLibrary>
  );
}
