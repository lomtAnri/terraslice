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
  // rhino3dm (Rhino .3dm export) loads its WebAssembly from its own folder at runtime too
  serverExternalPackages: ["@electric-sql/pglite", "rhino3dm"],
  outputFileTracingIncludes: {
    "/api/massing/3dm": ["./node_modules/rhino3dm/rhino3dm.js", "./node_modules/rhino3dm/rhino3dm.wasm", "./node_modules/rhino3dm/package.json"],
    "/api/export/3dm": ["./node_modules/rhino3dm/rhino3dm.js", "./node_modules/rhino3dm/rhino3dm.wasm", "./node_modules/rhino3dm/package.json"],
  },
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
    const legacy = LEGACY_HOSTS.filter((host) => new URL(siteUrl).host !== host).map((host) => ({
      source: "/:path((?!api/|_next/).*)",
      has: [{ type: "host" as const, value: host }],
      destination: `${siteUrl}/:path`,
      permanent: true,
    }));
    // A page requested over plain HTTP on the real domain goes to the same page over HTTPS. Without
    // this, http://topoluma.com/ answered 200 and Google indexed it as a second copy of the home page.
    // Only when the site itself is on HTTPS, so local runs on http://localhost are untouched.
    const https = siteUrl.startsWith("https://")
      ? [{
          source: "/:path*",
          has: [
            { type: "header" as const, key: "x-forwarded-proto", value: "http" },
            { type: "host" as const, value: new URL(siteUrl).hostname },
          ],
          destination: `${siteUrl}/:path*`,
          permanent: true,
        }]
      : [];
    return [...https, ...legacy];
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
      {
        // shared massing links are private to whoever holds them: never indexed, cached or sent on
        source: "/share/:token*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
