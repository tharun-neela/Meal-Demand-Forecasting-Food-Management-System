import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "@zxing/browser",
      "@zxing/library",
    ],
  },
};

export default nextConfig;

