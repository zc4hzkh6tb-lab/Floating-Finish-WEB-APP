import { prisma } from "@/lib/db";
import { type Stored } from "@/lib/designDb";
import type { DocDesign } from "@/lib/docDesign";
import { loadDocLook, loadStoredDocs } from "@/lib/docDesignDb";
import { mayUseImages, requireArea } from "@/lib/gate";
import { ImageLibrary } from "../../gestaltung/ImagePicker";
import { DocEditor } from "./DocEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dokumente gestalten" };

const info = (s: Stored<DocDesign> | null) => (s?.at ? `${new Date(s.at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" })} von ${s.by}` : null);

export default async function DocDesignPage() {
  const { user, level } = await requireArea("einstellungen");
  const [{ base, draft, live, before }, look, images, canUpload, canDelete] = await Promise.all([
    loadStoredDocs(),
    loadDocLook(),
    prisma.siteImage.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, width: true, height: true, size: true } }),
    mayUseImages(user, ["EDIT", "REQUEST"]),
    mayUseImages(user, ["EDIT"]),
  ]);
  const liveDesign = live?.design ?? base;
  return (
    <ImageLibrary initial={images} canUpload={canUpload} canDelete={canDelete}>
      <DocEditor
        initial={draft?.design ?? liveDesign}
        live={liveDesign}
        before={before?.design ?? null}
        base={base}
        draftRev={draft?.rev ?? 0}
        liveRev={live?.rev ?? 0}
        draftInfo={info(draft)}
        liveInfo={info(live)}
        level={level}
        siteAccent={look.siteAccent}
      />
    </ImageLibrary>
  );
}
