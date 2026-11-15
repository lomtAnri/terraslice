import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

/** Extra origins the browser may connect to, e.g. a local S3-compatible server in tests (R2 itself is https:). */
const extraConnect = (process.env.CSP_CONNECT_EXTRA ?? "").split(/[\s,]+/).filter((o) => /^https?:\/\/[\w.:-]+$/.test(o)).join(" ");

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // map tiles, elevation tiles, glyphs and sprites come from public HTTPS tile servers
  `connect-src 'self' https: data: blob:${extraConnect ? ` ${extraConnect}` : ""}`,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

/**
 * The old Vercel address (from before the rename) still serves the production deployment. Visitors
 * and search engines that arrive there are sent to the same page on the real domain with a permanent
 * redirect. API routes and build assets are left alone, so anything that still calls them keeps working.
 */
const LEGACY_HOSTS = ["terraslice.vercel.app"];
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // PGlite ships WebAssembly and data files that must be loaded from node_modules at runtime
  serverExternalPackages: ["@electric-sql/pglite"],
  reactStrictMode: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    if (!/^https?:\/\//.test(siteUrl)) return [];
    return LEGACY_HOSTS.filter((host) => new URL(siteUrl).host !== host).map((host) => ({
      source: "/:path((?!api/|_next/).*)",
      has: [{ type: "host" as const, value: host }],
      destination: `${siteUrl}/:path`,
      permanent: true,
    }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          // HTTPS only, for two years, once served over HTTPS in production (ignored by browsers on http://localhost)
          ...(isProd && process.env.INSECURE_COOKIES !== "1" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
        ],
      },
    ];
  },
};

export default nextConfig;
