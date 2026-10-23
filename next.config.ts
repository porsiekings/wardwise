import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a phone on the same Wi-Fi open the dev server via addresses like samdeb.192.168.1.5.nip.io
  allowedDevOrigins: ["*.nip.io", "**.nip.io"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    // This folder is the project root (there is an unrelated package-lock.json higher up).
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
