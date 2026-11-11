import { expect, test } from "@playwright/test";
import { MAPTERHORN_MAX_ZOOM, png, terrariumTile } from "./fixtures";
import { generateSite, setupPage } from "./helpers";

/**
 * The free AWS elevation tiles have whole rows of plain black tiles at high zoom levels (−32 768 m).
 * They must not reach the terrain: the engine and the map rebuild them from coarser tiles.
 */
test("falls back to Terrain Tiles and rebuilds their black 'no data' tiles from coarser tiles", async ({ page }) => {
  const con = await setupPage(page);
  const black = png(256, 256, (() => { const t = new Uint8Array(256 * 256 * 4); for (let k = 3; k < t.length; k += 4) t[k] = 255; return t; })());
  const served = { black: 0, fine: 0 };
  // the main service (Mapterhorn) is down, so everything comes from the fallback with its black tiles
  await page.route(/tiles\.mapterhorn\.com\//, (r) => r.fulfill({ status: 503, body: "", headers: { "access-control-allow-origin": "*" } }));
  await page.route(/elevation-tiles-prod\/terrarium\/(\d+)\/(\d+)\/(\d+)\.png/, (r) => {
    const [z, x, y] = /terrarium\/(\d+)\/(\d+)\/(\d+)\.png/.exec(r.request().url())!.slice(1).map(Number);
    // every third tile from zoom 14 up is empty, ancestors included, so some repairs need two levels
    const empty = z >= 14 && (x + y) % 3 === 0;
    served[empty ? "black" : "fine"]++;
    return r.fulfill({ status: 200, contentType: "image/png", body: empty ? black : terrariumTile(z, x, y), headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto("/studio");
  await generateSite(page);
  expect(served.black).toBeGreaterThan(0);

  await expect(page.getByText("Elevation gaps filled")).toBeVisible();
  const stats = (await page.getByText(/contours · \d+ buildings · -?\d+–-?\d+ m/).textContent())!;
  const [, lo, hi] = /(-?\d+)–(-?\d+) m/.exec(stats)!.map(Number);
  // the mock terrain is a gentle hill around 400–600 m; a black tile would pull the lowest point to −32 768 m
  expect(lo).toBeGreaterThan(300);
  expect(hi).toBeLessThan(1000);

  // the cursor readout samples the engine's grid
  const map = page.locator(".maplibregl-canvas");
  const box = (await map.boundingBox())!;
  for (const [fx, fy] of [[0.3, 0.3], [0.5, 0.5], [0.7, 0.6]]) {
    await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
    await expect(page.getByText(/\d+\.\d{5}, \d+\.\d{5} · [\d.]+ m/)).toBeVisible();
    const z = Number(/· ([\d.]+) m/.exec((await page.getByText(/\d+\.\d{5}, \d+\.\d{5} · [\d.]+ m/).textContent())!)![1]);
    expect(z).toBeGreaterThan(300);
  }
  con.assertClean();
});

test("takes elevation from Mapterhorn, enlarging its deepest level, without touching the fallback", async ({ page }) => {
  const con = await setupPage(page);
  const asked = { mt: new Set<number>(), aws: [] as string[] };
  page.on("request", (r) => {
    const u = r.url();
    const m = /tiles\.mapterhorn\.com\/(\d+)\//.exec(u);
    if (m) asked.mt.add(+m[1]);
    if (u.includes("elevation-tiles-prod")) asked.aws.push(u);
  });
  await page.goto("/studio");
  await generateSite(page);
  const stats = (await page.getByText(/contours · \d+ buildings · -?\d+–-?\d+ m/).textContent())!;
  const [, lo, hi] = /(-?\d+)–(-?\d+) m/.exec(stats)!.map(Number);
  // the same mock hill as the fallback serves (445–511 m there)
  expect(Math.abs(lo - 445)).toBeLessThanOrEqual(3);
  expect(Math.abs(hi - 511)).toBeLessThanOrEqual(3);
  expect(Number(/^(\d+) contours/.exec(stats)![1])).toBeGreaterThan(50);
  await expect(page.getByText("Elevation gaps filled")).toHaveCount(0);
  // the engine asked past the deepest level (404) and then used it
  expect([...asked.mt].some((z) => z > MAPTERHORN_MAX_ZOOM)).toBe(true);
  expect(asked.mt.has(MAPTERHORN_MAX_ZOOM)).toBe(true);
  expect(asked.aws).toEqual([]);
  con.assertClean();
});
