import path from "node:path";
import type { NextConfig } from "next";

// School website photos come from Supabase storage. Locally that is 127.0.0.1, which
// Next.js refuses to fetch from unless told to; online it is a normal public address.
const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
const supabaseIsLocal = ["127.0.0.1", "localhost"].includes(supabase.hostname);

const nextConfig: NextConfig = {
  // Lets a phone on the same Wi-Fi open the dev server via addresses like samdeb.192.168.1.5.nip.io
  allowedDevOrigins: ["*.nip.io", "**.nip.io"],
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [new URL(`${supabase.origin}/storage/v1/object/public/school-website/**`)],
    dangerouslyAllowLocalIP: supabaseIsLocal,
    // AVIF is about a third smaller than WebP for school photos, which matters on slow data.
    // Browsers that can't show AVIF get WebP.
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    serverActions: {
      // Photos are shrunk in the browser first (to about 300 KB); this leaves room to spare.
      bodySizeLimit: "4mb",
    },
  },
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
