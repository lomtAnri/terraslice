import { afterEach, describe, expect, it, vi } from "vitest";

/** next.config reads NEXT_PUBLIC_SITE_URL when it loads, so each case loads a fresh copy. */
async function redirectsFor(siteUrl: string) {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", siteUrl);
  vi.resetModules();
  const { default: config } = await import("../../next.config");
  return (await config.redirects?.()) ?? [];
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("redirects", () => {
  it("sends plain HTTP on the real domain to the same path over HTTPS, permanently", async () => {
    const rules = await redirectsFor("https://topoluma.com");
    const http = rules.find((r) => r.has?.some((h) => h.type === "header" && h.key === "x-forwarded-proto"));
    expect(http).toBeDefined();
    expect(http!.source).toBe("/:path*");
    expect(http!.destination).toBe("https://topoluma.com/:path*");
    expect(http!.permanent).toBe(true);
    expect(http!.has).toContainEqual({ type: "header", key: "x-forwarded-proto", value: "http" });
    // only the production host, so preview deployments and other hosts are left alone
    expect(http!.has).toContainEqual({ type: "host", value: "topoluma.com" });
  });

  it("keeps the old Vercel address redirect, with API routes and build assets excluded", async () => {
    const rules = await redirectsFor("https://topoluma.com/");
    const legacy = rules.find((r) => r.has?.some((h) => h.type === "host" && h.value === "terraslice.vercel.app"));
    expect(legacy).toMatchObject({ source: "/:path((?!api/|_next/).*)", destination: "https://topoluma.com/:path", permanent: true });
  });

  it("adds no HTTPS redirect when the site itself runs on HTTP, as in local development and tests", async () => {
    const rules = await redirectsFor("http://localhost:3000");
    expect(rules.some((r) => r.has?.some((h) => h.type === "header"))).toBe(false);
  });

  it("adds nothing without a site URL", async () => {
    expect(await redirectsFor("")).toEqual([]);
  });
});
