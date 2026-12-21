import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fotos und PDFs in Formularen. Große Kundendateien laufen in Stücken über /api/upload.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
