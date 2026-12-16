import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["pdf-parse", "tesseract.js", "exceljs", "mammoth"],
};

export default nextConfig;
