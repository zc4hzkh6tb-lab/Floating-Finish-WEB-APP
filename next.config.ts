import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["unpdf"], // liest PDFs, verträgt das Bündeln nicht
  // Fotos und PDFs in Formularen. Große Kundendateien laufen in Stücken über /api/upload.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
