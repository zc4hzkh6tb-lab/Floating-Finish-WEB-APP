import { PinButton } from "./Favorites";

/** Kurze Erklärung unter dem Titel. Lange Texte und alles am Handy klappen erst auf Tipp auf. */
function Intro({ children }: { children: React.ReactNode }) {
  const long = typeof children === "string" && children.length > 200;
  return (
    <>
      {!long && <div className="mt-1 hidden text-sm text-neutral-400 lg:block">{children}</div>}
      <details className={`mt-1 text-sm text-neutral-400 ${long ? "" : "lg:hidden"}`}>
        <summary className="ff-tap w-fit cursor-pointer py-1 text-xs text-neutral-500 hover:text-white">So funktioniert diese Seite</summary>
        <div className="mt-1 max-w-3xl">{children}</div>
      </details>
    </>
  );
}

/** intro: Erklärung zur Seite. back: Rücksprung, bleibt immer sichtbar. */
export function Page({ title, intro, back, children, actions }: { title: string; intro?: React.ReactNode; back?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-5 lg:py-8">
      {back && <div className="mb-2 text-sm">{back}</div>}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h1 className="flex min-w-0 items-center gap-1 text-2xl font-bold"><span className="min-w-0 break-words">{title}</span><PinButton title={title} /></h1>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {intro && <Intro>{intro}</Intro>}
      <div className="mt-4 space-y-4 lg:mt-6">{children}</div>
    </div>
  );
}

/** Eintrag einer Stammdatenliste: zu sehen ist nur die Kopfzeile, das Formular klappt auf. */
export function Fold({ title, meta, muted, isNew, open, children }: { title: React.ReactNode; meta?: React.ReactNode; muted?: boolean; isNew?: boolean; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className={`ff-fold rounded-xl border ${muted ? "border-neutral-800 opacity-60" : isNew ? "border-dashed border-neutral-600" : "border-neutral-700"}`}>
      <summary className="flex cursor-pointer items-center gap-2 rounded-xl px-4 py-3 hover:bg-neutral-900">
        <span className={`font-semibold ${isNew ? "text-amber-400" : ""}`}>{isNew && "＋ "}{title}</span>
        {meta && <span className="min-w-0 flex-1 truncate text-sm text-neutral-400">{meta}</span>}
        <span aria-hidden className="ff-arrow ml-auto text-neutral-500 transition-transform">›</span>
      </summary>
      <div className="p-4 pt-1">{children}</div>
    </details>
  );
}

export function Card({ children, muted, title }: { children: React.ReactNode; muted?: boolean; title?: string }) {
  return <div className={`rounded-xl border p-4 ${muted ? "border-neutral-800 opacity-60" : "border-neutral-700"}`}>{title && <h2 className="mb-3 font-semibold">{title}</h2>}{children}</div>;
}

export function L({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs text-neutral-400">{label}</span>
      {children}
    </label>
  );
}

export function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-amber-500" />
      {label}
    </label>
  );
}

export function SaveButton({ label = "Speichern" }: { label?: string }) {
  return <button type="submit" className="btn-primary !px-4 !py-2 text-sm">{label}</button>;
}

export function DeleteButton({ action, id, label = "Löschen" }: { action: (f: FormData) => Promise<void>; id: string; label?: string }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="btn-ghost !border-red-900 text-red-400 hover:!border-red-600">{label}</button>
    </form>
  );
}

export const NewTitle = ({ children }: { children: React.ReactNode }) => <h2 className="mb-3 font-semibold text-amber-400">{children}</h2>;

export const Back = ({ href, label }: { href: string; label: string }) => (
  <a href={href} className="text-amber-400 hover:underline">← {label}</a>
);
