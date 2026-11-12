import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { clearOsmCache, generateSite, setupPage } from "./helpers";

/** Terraslice's own map data: PMTiles read from public storage with HTTP range requests, Overpass as fallback. */
const ARCHIVE = readFileSync("tests/fixtures/geodata-mini.pmtiles");

async function serveArchive(page: Page, opts: { fail?: boolean } = {}) {
  const ranges: string[] = [];
  await page.route("https://geodata.test/**", async (route) => {
    if (opts.fail) return route.fulfill({ status: 503, body: "", headers: { "access-control-allow-origin": "*" } });
    const range = route.request().headers()["range"] ?? "";
    ranges.push(range);
    const m = /bytes=(\d+)-(\d+)/.exec(range);
    const start = m ? Number(m[1]) : 0, end = m ? Math.min(Number(m[2]), ARCHIVE.length - 1) : ARCHIVE.length - 1;
    await route.fulfill({
      status: m ? 206 : 200, body: ARCHIVE.subarray(start, end + 1),
      headers: {
        "content-type": "application/octet-stream", "accept-ranges": "bytes", etag: '"fixture-1"',
        "content-range": `bytes ${start}-${end}/${ARCHIVE.length}`, "access-control-allow-origin": "*",
        "access-control-expose-headers": "etag, content-range",
      },
    });
  });
  return ranges;
}

test.describe("own map data", () => {
  test.afterEach(async ({ request }) => {
    await request.get("http://localhost:4010/__mode?geodata=off");
    await request.get("http://localhost:4010/__mode?overpass=ok");
  });

  test("loads the area from the PMTiles archive with range requests, without asking Overpass", async ({ page, request }) => {
    const con = await setupPage(page);
    await clearOsmCache();
    await request.get("http://localhost:4010/__mode?geodata=on");
    await request.get("http://localhost:4010/__mode?overpass=ok"); // also resets the query log
    const ranges = await serveArchive(page);
    await page.goto("/studio");
    await generateSite(page);
    await expect(page.getByText(/contours · 3 buildings/)).toBeVisible();
    await expect(page.locator("[data-map-source]")).toHaveAttribute("data-map-source", "own:ge-tbilisi-test@test");
    expect(ranges.length).toBeGreaterThan(0);
    expect(ranges.every((r) => /^bytes=\d+-\d+$/.test(r))).toBe(true);
    const log = await (await request.get("http://localhost:4010/__mode?log=1")).json() as { queries: unknown[] };
    expect(log.queries).toHaveLength(0);
    // building attributes survive the trip: floors (Block A has 5) and use (the school)
    const modes = page.getByRole("radiogroup", { name: "Colour buildings by" });
    await modes.getByRole("radio", { name: "Floors" }).click();
    await expect(page.getByTestId("building-legend").getByRole("button", { name: /3–5 F/ })).toBeVisible();
    await modes.getByRole("radio", { name: "Type" }).click();
    await expect(page.getByTestId("building-legend").getByRole("button", { name: /School/ })).toBeVisible();
    con.assertClean();
  });

  test("falls back to Overpass when the archive cannot be read", async ({ page, request }) => {
    const con = await setupPage(page);
    await clearOsmCache();
    await request.get("http://localhost:4010/__mode?geodata=on");
    await serveArchive(page, { fail: true });
    await page.goto("/studio");
    await generateSite(page);
    await expect(page.getByText(/contours · 3 buildings/)).toBeVisible();
    await expect(page.locator("[data-map-source]")).toHaveAttribute("data-map-source", "overpass");
    con.assertClean();
  });
});
