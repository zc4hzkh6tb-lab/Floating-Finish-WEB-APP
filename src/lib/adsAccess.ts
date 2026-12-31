import "server-only";
import { currentUser } from "./auth";
import { permsOf } from "./gate";

/** Solange die Werbeseite nicht freigeschaltet ist, sehen sie nur Leute mit Zugang zum Werbungstool. */
export async function mayPreviewAds() {
  const u = await currentUser();
  return !!u && (await permsOf(u)).werbung !== "NONE";
}
