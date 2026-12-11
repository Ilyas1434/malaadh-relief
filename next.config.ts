import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: false,
  partialPrefetching: false,
  // admin.malaadh.org opens straight onto the admin portal.
  async rewrites() {
    return {
      beforeFiles: [{ source: "/", has: [{ type: "host", value: "admin.malaadh.org" }], destination: "/admin" }],
      afterFiles: [],
      fallback: [],
    };
  },
  // www.malaadh.org forwards to malaadh.org, so each page has one address.
  async redirects() {
    return [{ source: "/:path*", has: [{ type: "host", value: "www.malaadh.org" }], destination: "https://malaadh.org/:path*", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      // The brand SVGs are imported as text and drawn inline (BrandMark, the share image).
      // On Cloudflare the server has no disk to read public/ from at request time.
      "*.svg": {
        condition: { path: /^public\/brand\// },
        type: "raw",
      },
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

// Lets `next dev` use local copies of the Cloudflare bindings (the R2 store).
initOpenNextCloudflareForDev();
