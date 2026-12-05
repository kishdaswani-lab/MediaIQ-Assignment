import type { NextConfig } from "next";
import { securityHeaders } from "./src/server/ops/security-headers";

const nextConfig: NextConfig = {
  distDir: process.env.MEDIAIQ_NEXT_DIST_DIR || ".next",
  /* config options here */
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({ vercel: process.env.VERCEL === "1" }),
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
