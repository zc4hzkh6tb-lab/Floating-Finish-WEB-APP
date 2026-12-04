import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Uploads im Kundenportal (Logos, Grafiken) – Vercel erlaubt max. 4,5 MB pro Anfrage
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
