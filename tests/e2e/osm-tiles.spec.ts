import { expect, test } from "@playwright/test";
import { clearOsmCache, generateSite, setupPage } from "./helpers";

/** Map data is loaded tile by tile: busy servers are retried, dense tiles are split, nothing is too big to send. */
test.describe("OpenStreetMap tiles", () => {
  test.afterEach(async ({ request }) => { await request.get("http://localhost:4010/__mode?overpass=ok"); });

  test("splits tiles too dense for one response and still gets the full map", async ({ page, request }) => {
    test.setTimeout(120_000);
    const con = await setupPage(page);
    await clearOsmCache();
    await request.get("http://localhost:4010/__mode?overpass=dense");
    const tileAnswers: { status: number; size: number; z: number }[] = [];
    page.on("response", async (r) => {
      const m = /\/api\/osm\/tile\/(\d+)\//.exec(r.url());
      if (m) tileAnswers.push({ status: r.status(), z: Number(m[1]), size: (await r.body().catch(() => Buffer.alloc(0))).length });
    });
    await page.goto("/studio");
    await generateSite(page);
    await expect(page.getByText(/contours · 3 buildings/)).toBeVisible();
    // no fallback was needed
    await expect(page.getByText(/simplified map tiles/)).toHaveCount(0);
    await expect.poll(() => tileAnswers.filter((a) => a.status === 413).length).toBeGreaterThan(0);
    expect(tileAnswers.some((a) => a.status === 200 && a.z === 16)).toBe(true);
    // every answer stayed far below the 4.5 MB serverless response limit
    expect(Math.max(...tileAnswers.map((a) => a.size))).toBeLessThan(4_000_000);
    const log = await (await request.get("http://localhost:4010/__mode?log=1")).json() as { queries: { span: number }[] };
    expect(log.queries.some((q) => q.span < 0.008)).toBe(true);
    con.assertClean();
  });

  test("retries a busy server instead of falling back", async ({ page, request }) => {
    test.setTimeout(120_000);
    const con = await setupPage(page);
    await clearOsmCache();
    await request.get("http://localhost:4010/__mode?overpass=flaky");
    await page.goto("/studio");
    await generateSite(page);
    await expect(page.getByText(/contours · 3 buildings/)).toBeVisible();
    await expect(page.getByText(/simplified map tiles/)).toHaveCount(0);
    const log = await (await request.get("http://localhost:4010/__mode?log=1")).json() as { queries: unknown[] };
    expect(log.queries.length).toBeGreaterThan(1);
    con.assertClean();
  });
});
