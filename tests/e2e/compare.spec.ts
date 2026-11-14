import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { IMAGERY_COLORS } from "./fixtures";
import { generateSite, setupPage, signUp } from "./helpers";

/**
 * Imagery comparison: swipe in one MapLibre map (provider B clipped to the right of the divider),
 * side by side with a synchronised second map, provider metadata, "find best imagery" and the
 * per-user preference. Imagery is mocked with one colour per provider so pixels tell which shows.
 */
type RGB = readonly [number, number, number];
const near = (c: RGB, ref: readonly number[], tol = 40) => Math.abs(c[0] - ref[0]) + Math.abs(c[1] - ref[1]) + Math.abs(c[2] - ref[2]) < tol * 3;

async function mapBox(page: Page) {
  return (await page.locator(".maplibregl-canvas").first().boundingBox())!;
}

/** Average colour of a small patch of the screen at a fraction of the map's width, mid-height. */
async function colorAt(page: Page, fx: number, fy = 0.62): Promise<RGB> {
  const b = await mapBox(page);
  const x = Math.round(b.x + b.width * fx), y = Math.round(b.y + b.height * fy);
  const buf = await page.screenshot({ clip: { x: x - 3, y: y - 3, width: 6, height: 6 } });
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const px = info.width * info.height, c = [0, 0, 0];
  for (let i = 0; i < px; i++) for (let k = 0; k < 3; k++) c[k] += data[i * info.channels + k];
  return [c[0] / px, c[1] / px, c[2] / px];
}

async function openCompare(page: Page) {
  await page.goto("/studio");
  await generateSite(page);
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByTestId("compare-bar")).toBeVisible();
  // let both imagery sources finish loading
  await expect(page.getByTestId("compare-chip-left").getByLabel("Loading tiles")).toHaveCount(0, { timeout: 20_000 });
  await page.waitForTimeout(600);
}

test.describe("imagery comparison", () => {
  test("swipe: two providers in one map, clipped at a draggable, keyboard-accessible divider", async ({ page }) => {
    test.setTimeout(120_000);
    const con = await setupPage(page);
    const hosts = new Set<string>();
    page.on("request", (r) => { const u = new URL(r.url()); if (/eox|gibs|arcgis|nationalmap|hotosm/.test(u.host)) hosts.add(u.host + (u.pathname.includes("/stac/") ? "/stac" : u.pathname.includes("/raster/") ? "/raster" : "")); });
    await openCompare(page);

    // defaults without an Esri key: Sentinel-2 2016 left, NASA HLS right, divider in the middle
    await expect(page.getByLabel("Left imagery", { exact: true })).toHaveValue("s2-2016");
    await expect(page.getByLabel("Right imagery", { exact: true })).toHaveValue("hls");
    const handle = page.getByRole("slider", { name: "Comparison divider" });
    await expect(handle).toHaveAttribute("aria-valuenow", "50");
    await expect(page.getByTestId("compare-pct")).toHaveText("50%");
    expect(near(await colorAt(page, 0.04), IMAGERY_COLORS.eox)).toBe(true);
    expect(near(await colorAt(page, 0.96), IMAGERY_COLORS.gibs)).toBe(true);

    // labels and metadata: published resolution, date, quality, attribution of both
    const left = page.getByTestId("compare-chip-left"), right = page.getByTestId("compare-chip-right");
    await expect(left).toContainText("Sentinel-2 cloudless 2016");
    await expect(left).toContainText("10 m");
    await expect(left).toContainText("Medium");
    await expect(right).toContainText("NASA HLS");
    await expect(right).toContainText("30 m");
    await expect(right).toContainText("Low");
    await page.locator(".maplibregl-ctrl-attrib-button").click().catch(() => {});
    await expect(page.locator(".maplibregl-ctrl-attrib").first()).toContainText("EOX IT Services GmbH");
    await expect(page.locator(".maplibregl-ctrl-attrib").first()).toContainText("GIBS");
    await left.getByRole("button", { name: /About Sentinel-2/ }).click();
    await expect(left).toContainText("CC BY 4.0");
    await expect(left).toContainText("not a professional accuracy guarantee");
    await left.getByRole("button", { name: /About Sentinel-2/ }).click();

    // only the two compared providers load tiles (the OpenAerialMap catalogue search is metadata)
    expect([...hosts].filter((h) => !h.endsWith("/stac")).sort()).toEqual(["gibs.earthdata.nasa.gov", "tiles.maps.eox.at"].sort());
    expect(hosts.has("api.imagery.hotosm.org/stac")).toBe(true);

    // keyboard: End shows only the left provider, Home only the right one
    await handle.focus();
    await page.keyboard.press("End");
    await expect(handle).toHaveAttribute("aria-valuenow", "100");
    await page.waitForTimeout(300);
    expect(near(await colorAt(page, 0.96), IMAGERY_COLORS.eox)).toBe(true);
    await page.keyboard.press("Home");
    await expect(handle).toHaveAttribute("aria-valuenow", "0");
    await page.waitForTimeout(300);
    expect(near(await colorAt(page, 0.04), IMAGERY_COLORS.gibs)).toBe(true);
    await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(handle).toHaveAttribute("aria-valuenow", "11");
    await page.getByRole("button", { name: "Reset the divider to the centre" }).click();
    await expect(handle).toHaveAttribute("aria-valuenow", "50");

    // mouse drag of the handle moves the divider, not the map
    const cam0 = await page.locator(".maplibregl-map").first().getAttribute("data-camera");
    const hb = (await handle.boundingBox())!, mb = await mapBox(page);
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(mb.x + mb.width * 0.3, hb.y + hb.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(handle).toHaveAttribute("aria-valuenow", "30");
    await page.waitForTimeout(400);
    expect(await page.locator(".maplibregl-map").first().getAttribute("data-camera")).toBe(cam0);
    expect(near(await colorAt(page, 0.4), IMAGERY_COLORS.gibs)).toBe(true);
    expect(near(await colorAt(page, 0.2), IMAGERY_COLORS.eox)).toBe(true);

    // panning the map keeps the divider where it is, and both images stay aligned under it
    await page.mouse.move(mb.x + mb.width * 0.7, mb.y + mb.height * 0.85);
    await page.mouse.down();
    await page.mouse.move(mb.x + mb.width * 0.6, mb.y + mb.height * 0.8, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    await expect(handle).toHaveAttribute("aria-valuenow", "30");
    expect(await page.locator(".maplibregl-map").first().getAttribute("data-camera")).not.toBe(cam0);

    // switching a provider reloads only that side
    await page.getByLabel("Left imagery", { exact: true }).selectOption("usgs");
    await expect(left).toContainText("USGS National Map Imagery");
    await page.getByLabel("Left imagery", { exact: true }).selectOption("s2-2016");

    // a day without NASA imagery: tiles fail and the label says so, the map keeps working
    await page.getByLabel("Date of the NASA HLS image").fill("2016-01-01");
    await expect(right).toContainText("No imagery in this view", { timeout: 20_000 });
    await expect(right).toContainText("Unknown"); // no imagery: no rating
    expect(near(await colorAt(page, 0.04), IMAGERY_COLORS.eox)).toBe(true);

    await page.getByRole("button", { name: "Close comparison" }).click();
    await expect(page.getByTestId("compare-bar")).toHaveCount(0);
    await expect(page.getByRole("radiogroup", { name: "Basemap" })).toBeVisible();
    con.assertClean();
  });

  test("touch drag moves the divider on a phone", async ({ page }) => {
    test.setTimeout(90_000);
    await setupPage(page);
    await page.setViewportSize({ width: 820, height: 1000 });
    await openCompare(page);
    const handle = page.getByRole("slider", { name: "Comparison divider" });
    const hb = (await handle.boundingBox())!, mb = await mapBox(page);
    const cdp = await page.context().newCDPSession(page);
    const pt = (x: number, y: number) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
    const y = hb.y + hb.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(hb.x + hb.width / 2, y) });
    for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(hb.x + hb.width / 2 + ((mb.x + mb.width * 0.75) - (hb.x + hb.width / 2)) * (i / 6), y) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(handle).toHaveAttribute("aria-valuenow", "75");
  });

  test("side by side: two synchronised maps with their own providers", async ({ page }) => {
    test.setTimeout(90_000);
    const con = await setupPage(page);
    await openCompare(page);
    await page.getByRole("radio", { name: "Side by side" }).click();
    const side = page.getByTestId("compare-side-map");
    await expect(side).toBeVisible();
    await expect(page.getByRole("slider", { name: "Comparison divider" })).toHaveCount(0);
    const main = page.locator(".maplibregl-map").first();
    await expect.poll(async () => (await side.getAttribute("data-camera")) !== null).toBe(true);
    // pan the left map: the right one follows to the same centre and zoom
    const mb = (await main.boundingBox())!;
    await page.mouse.move(mb.x + mb.width * 0.5, mb.y + mb.height * 0.85);
    await page.mouse.down();
    await page.mouse.move(mb.x + mb.width * 0.3, mb.y + mb.height * 0.7, { steps: 8 });
    await page.mouse.up();
    const same = async () => { const [m, s] = [await main.getAttribute("data-camera"), await side.getAttribute("data-camera")]; return m !== null && m === s; };
    await expect.poll(same, { timeout: 8_000 }).toBe(true);
    const moved = await main.getAttribute("data-camera");
    // zoom on the right map: the left one follows
    const sb = (await side.boundingBox())!;
    await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(1200);
    await expect.poll(same, { timeout: 8_000 }).toBe(true);
    expect(await main.getAttribute("data-camera")).not.toBe(moved); // the zoom on the right moved the left map too
    // the right pane shows provider B, the left pane provider A
    const lb = (await main.boundingBox())!;
    const sample = async (x: number, y: number) => {
      const buf = await page.screenshot({ clip: { x: x - 3, y: y - 3, width: 6, height: 6 } });
      const { data } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
      return [data[0], data[1], data[2]] as const;
    };
    expect(near(await sample(sb.x + sb.width - 20, sb.y + sb.height * 0.6), IMAGERY_COLORS.gibs)).toBe(true);
    expect(near(await sample(lb.x + 20, lb.y + lb.height * 0.6), IMAGERY_COLORS.eox)).toBe(true);
    await page.getByLabel("Right imagery", { exact: true }).selectOption("usgs");
    await expect(page.getByTestId("compare-chip-right")).toContainText("USGS");
    con.assertClean();
  });

  test("find best imagery explains its choice; the preferred provider is saved per account", async ({ page, browser }) => {
    test.setTimeout(120_000);
    await setupPage(page);
    await signUp(page, "Imagery Tester");
    await openCompare(page);
    await page.getByRole("button", { name: "Find best imagery" }).click();
    const dialog = page.getByRole("dialog", { name: "Best available imagery here" });
    const rows = dialog.getByTestId("best-row");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    // the drone survey over the site is finest and has tiles here; USGS is outside its coverage
    await expect(rows.first()).toContainText("Recommended");
    await expect(rows.first()).toContainText("OpenAerialMap: Test drone survey");
    await expect(rows.first()).toContainText("Resolution 12 cm");
    await expect(rows.first()).toContainText("Taken 2025-05-31");
    await expect(dialog.getByTestId("best-row").filter({ hasText: "USGS" })).toContainText("Outside this source's coverage");
    await expect(dialog).toContainText("not an accuracy guarantee");
    // nothing switches until the user chooses
    await expect(page.getByLabel("Left imagery", { exact: true })).toHaveValue("s2-2016");
    await rows.first().getByRole("button", { name: "Show left" }).click();
    await expect(page.getByLabel("Left imagery", { exact: true })).toHaveValue("oam:e2e-survey-1");
    await expect(page.getByTestId("compare-chip-left")).toContainText("12 cm");

    // make NASA HLS this account's Satellite imagery
    await page.getByRole("button", { name: "Find best imagery" }).click();
    await dialog.getByTestId("best-row").filter({ hasText: "NASA HLS" }).getByRole("button", { name: "Use for Satellite view" }).click();
    await expect(page.getByText("Satellite view updated")).toBeVisible();
    expect(await (await page.request.get("/api/account/preferences")).json()).toEqual({ imagery: "hls" });
    // restored on the next visit: the Satellite basemap loads NASA tiles
    await page.keyboard.press("Escape");
    const gibs: string[] = [];
    page.on("request", (r) => { if (r.url().includes("gibs.earthdata.nasa.gov")) gibs.push(r.url()); });
    await page.goto("/studio");
    await page.getByRole("radio", { name: "Satellite" }).click();
    await expect.poll(() => gibs.length, { timeout: 15_000 }).toBeGreaterThan(0);

    // another account keeps its own preference
    const ctx2 = await browser.newContext();
    const p2 = await ctx2.newPage();
    await setupPage(p2);
    await signUp(p2, "Other Tester");
    expect(await (await p2.request.get("/api/account/preferences")).json()).toEqual({ imagery: null });
    expect((await p2.request.put("/api/account/preferences", { data: { imagery: "google" } })).status()).toBe(400);
    await ctx2.close();
    expect(await (await page.request.get("/api/account/preferences")).json()).toEqual({ imagery: "hls" });
    // not signed in: no access
    const anon = await browser.newContext();
    expect((await anon.request.get(`${new URL(page.url()).origin}/api/account/preferences`)).status()).toBe(401);
    await anon.close();
  });
});
