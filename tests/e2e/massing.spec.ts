import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { generateSite, setupPage, signUp } from "./helpers";

async function drawParcel(page: Page) {
  await page.getByRole("tab", { name: "Parcel" }).click();
  const panel = page.getByRole("tabpanel", { name: "Parcel" });
  await panel.getByRole("button", { name: "Draw on the map" }).click();
  const box = (await page.locator(".maplibregl-canvas").boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  for (const [dx, dy] of [[-160, -110], [160, -110], [160, 110], [-160, 110]]) await page.mouse.click(cx + dx, cy + dy);
  await page.mouse.click(cx - 160, cy - 110);
  await expect(page.getByText("Parcel drawn")).toBeVisible();
  await panel.getByLabel("Height limit").fill("20");
  await panel.getByLabel("Floor area ratio (FAR)").fill("3");
  await panel.getByLabel("side setback").fill("0");
  await panel.getByLabel("front setback").fill("0");
  await panel.getByLabel("rear setback").fill("0");
}

const bytesOf = async (d: import("@playwright/test").Download) => readFileSync((await d.path())!);

test.describe("massing and feasibility", () => {
  test("adds typologies, works out the figures, checks rules, keeps scenarios, exports and shares a view", async ({ page, browser }) => {
    test.setTimeout(240_000);
    const con = await setupPage(page);
    await signUp(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByLabel("Project name").fill("Massing test");
    await drawParcel(page);

    await page.getByRole("tab", { name: "Massing" }).click();
    const panel = page.getByTestId("massing-panel");
    await expect(panel).toBeVisible();
    await expect(page.getByTestId("plan-editor")).toBeVisible();
    await expect(panel.getByTestId("massing-summary")).toContainText("0 m² GFA");

    // a lamella: 60 × 13 m, 6 floors
    await panel.getByRole("button", { name: "Add Lamella" }).click();
    await expect(panel.getByTestId("volume-list").locator("li")).toHaveCount(1);
    await expect(panel.getByTestId("volume-editor")).toBeVisible();
    await expect(panel.getByTestId("typology-params")).toBeVisible();
    await expect(panel.getByTestId("massing-summary")).toContainText("4,680 m² GFA");
    // one floor more, then a longer slab through its parameters
    await panel.getByRole("button", { name: "One floor more" }).click();
    await expect(panel.getByTestId("massing-summary")).toContainText("5,460 m² GFA");
    await expect(panel.getByTestId("volume-height")).toHaveText("21.0 m");
    await panel.getByTestId("typology-params").getByLabel("Length").fill("50");
    await panel.getByTestId("typology-params").getByLabel("Length").press("Enter");
    await expect(panel.getByTestId("massing-summary")).toContainText("4,550 m² GFA");

    // feasibility: the height rule is broken at 7 × 3 m = 21 m
    await panel.getByRole("tab", { name: "Feasibility" }).click();
    await expect(panel.getByTestId("feasibility-metrics").locator('[data-metric="gfa"]')).toHaveText("4,550 m²");
    await expect(panel.getByTestId("feasibility-metrics").locator('[data-metric="units"]')).not.toHaveText("0");
    const height = panel.getByTestId("rule-list").getByRole("button", { name: /Height limit/ });
    await expect(height).toHaveAttribute("data-status", "fail");
    // a lower floor height brings it under the limit
    await panel.getByTestId("assumptions").getByLabel("Floor-to-floor, Residential").fill("2.8");
    await panel.getByTestId("assumptions").getByLabel("Floor-to-floor, Residential").press("Enter");
    await panel.getByRole("tab", { name: "Massing" }).click();
    await panel.getByLabel("Floor-to-floor height").fill("2.8");
    await panel.getByLabel("Floor-to-floor height").press("Enter");
    await panel.getByRole("tab", { name: "Feasibility" }).click();
    await expect(panel.getByTestId("rule-list").getByRole("button", { name: /Height limit/ })).toHaveAttribute("data-status", "ok");
    // the dwelling mix drives the count
    await expect(panel.getByTestId("unit-mix")).toBeVisible();

    // scenarios: a copy, a change in it, and the comparison
    await panel.getByRole("tab", { name: "Scenarios" }).click();
    await panel.getByRole("button", { name: "Copy current" }).click();
    await expect(panel.getByTestId("scenario-list").locator("li")).toHaveCount(2);
    await expect(panel.getByLabel("Active scenario")).toHaveValue(/.+/);
    await panel.getByRole("tab", { name: "Massing" }).click();
    await panel.getByRole("button", { name: "Add Point tower" }).click();
    await expect(panel.getByTestId("volume-list").locator("li")).toHaveCount(3);
    await panel.getByRole("tab", { name: "Scenarios" }).click();
    const compare = panel.getByTestId("scenario-compare");
    await expect(compare.locator("thead th")).toHaveCount(3);
    await expect(compare).toContainText("Scenario A");
    await expect(compare).toContainText("Scenario B");
    // back to A: its single lamella returns
    await panel.getByRole("radio", { name: "Make Scenario A active" }).check();
    await panel.getByRole("tab", { name: "Massing" }).click();
    await expect(panel.getByTestId("volume-list").locator("li")).toHaveCount(1);

    // the 3D view shows the massing on the map
    await panel.getByRole("radio", { name: "3D" }).click();
    await expect(page.getByTestId("plan-editor")).toBeHidden();
    await expect(page.locator(".maplibregl-canvas")).toBeVisible();
    await panel.getByRole("radio", { name: "Plan" }).click();
    await expect(page.getByTestId("plan-editor")).toBeVisible();

    // exports: spreadsheet, report and a real Rhino file
    await panel.getByRole("tab", { name: "Export" }).click();
    let dl = page.waitForEvent("download");
    await panel.getByTestId("export-xlsx").click();
    let d = await dl;
    expect(d.suggestedFilename()).toMatch(/^massing-test-scenario-a\.xlsx$/);
    expect((await bytesOf(d)).subarray(0, 2).toString()).toBe("PK");
    dl = page.waitForEvent("download");
    await panel.getByTestId("export-3dm").click();
    d = await dl;
    expect(d.suggestedFilename()).toMatch(/\.3dm$/);
    expect((await bytesOf(d)).subarray(0, 32).toString("latin1")).toContain("3D Geometry File Format");
    dl = page.waitForEvent("download", { timeout: 90_000 });
    await panel.getByTestId("export-report").click();
    d = await dl;
    expect((await bytesOf(d)).subarray(0, 5).toString()).toBe("%PDF-");

    // save, then share a read-only view
    await page.getByRole("button", { name: /Save project|Save/ }).first().click();
    await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}/);
    const projectId = page.url().split("/studio/")[1];
    await panel.getByLabel("Shared view title").fill("Option study");
    await panel.getByTestId("create-share").click();
    const link = await panel.getByLabel("Share link").inputValue();
    expect(link).toMatch(/\/share\/[A-Za-z0-9_-]{43}$/);
    await expect(panel.getByTestId("share-list").locator("li")).toHaveCount(1);

    const guest = await browser.newContext();
    const view = await guest.newPage();
    const res = await view.goto(link);
    expect(res?.status()).toBe(200);
    expect(res?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(view.getByTestId("share-title")).toHaveText("Option study");
    await expect(view.getByTestId("share-metrics")).toBeVisible();
    // the shared page says nothing of the project or its owner
    const html = await view.content();
    expect(html).not.toContain(projectId);
    expect(html).not.toContain("Ada Planner");
    // the owner's API is closed to the guest
    expect((await view.request.get(`/api/projects/${projectId}/shares`)).status()).toBe(401);

    // turned off: the link stops working
    await panel.getByTestId("share-list").getByRole("button", { name: "Turn off" }).click();
    await expect(panel.getByTestId("share-list")).toContainText("Turned off");
    const again = await view.goto(link);
    expect(again?.status()).toBe(404);
    await expect(view.getByText("This link does not work")).toBeVisible();
    expect((await view.goto(link.replace(/.{4}$/, "AAAA")))?.status()).toBe(404);
    await guest.close();
    con.assertClean();
  });

  test("renders the presentation image from the 3D site model", async ({ page }) => {
    test.setTimeout(240_000);
    const con = await setupPage(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByRole("tab", { name: "Massing" }).click();
    const panel = page.getByTestId("massing-panel");
    await panel.getByRole("button", { name: "Add Generic residential" }).click();
    await panel.getByRole("tab", { name: "Presentation" }).click();
    await expect(page.getByTestId("presentation-view")).toBeVisible({ timeout: 90_000 });
    await panel.getByLabel("Image size").selectOption("hd");
    const dl = page.waitForEvent("download", { timeout: 120_000 });
    await panel.getByTestId("render-image").click();
    const d = await dl;
    expect(d.suggestedFilename()).toMatch(/\.png$/);
    const png = await bytesOf(d);
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    // 1920 × 1080, as chosen
    expect(png.readUInt32BE(16)).toBe(1920);
    expect(png.readUInt32BE(20)).toBe(1080);
    con.assertClean();
  });
});
