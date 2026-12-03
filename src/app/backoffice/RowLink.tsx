"use client";

import { useRouter } from "next/navigation";

/** Ganze Tabellenzeile klickbar machen. */
export function RowLink({ href, className = "", children }: { href: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <tr
      tabIndex={0}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a,button,input,select,form")) return;
        if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
        else router.push(href);
      }}
      onKeyDown={(e) => e.key === "Enter" && router.push(href)}
      className={`cursor-pointer hover:bg-neutral-900/70 focus:bg-neutral-900/70 focus:outline-none ${className}`}
    >
      {children}
    </tr>
  );
}
