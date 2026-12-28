import type { NoticeContent } from "@/lib/notice";

/** Das Fenster, wie es in der App erscheint. preview = Vorschau im Backoffice ohne Funktion. */
export function NoticeView({ content, button, preview, children }: { content: NoticeContent; button: string; preview?: boolean; children?: React.ReactNode }) {
  const Title = preview ? "h3" : "h1";
  return (
    <div className="w-full max-w-lg rounded-2xl border border-neutral-700 bg-neutral-900 p-5">
      <Title className="text-xl font-bold">{content.title}</Title>
      <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-neutral-200">{content.text}</div>
      <label className="mt-5 flex items-start gap-3 rounded-xl border border-neutral-700 p-3 text-sm font-medium">
        <input type="checkbox" name={preview ? undefined : "accept"} required={!preview} disabled={preview} className="mt-0.5 size-5 shrink-0 accent-amber-500" />
        {content.check}
      </label>
      {children}
      <button type={preview ? "button" : "submit"} disabled={preview} className="btn-primary mt-4 w-full">{button}</button>
    </div>
  );
}
