import type { Metadata } from "next";
import { AppHeader } from "./AppHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Floating Finish", template: "%s · Floating Finish" },
  description: "Livestream-Produktion für Tractor-Pulling-Veranstaltungen",
  appleWebApp: { capable: true, title: "FF Team", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};

export const viewport = { themeColor: "#0a0a0a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body className="min-h-screen bg-neutral-950 text-neutral-100 antialiased">
        <AppHeader />
        <main>{children}</main>
      </body>
    </html>
  );
}
