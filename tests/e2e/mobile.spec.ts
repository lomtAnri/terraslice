import { expect, test } from "@playwright/test";
import { generateSite, setupPage, signUp } from "./helpers";

test.describe("mobile", () => {
  test("landing page fits the screen and the menu works", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/");
    // no horizontal scrolling
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).click();
    const nav = page.getByRole("navigation", { name: "Mobile" });
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "Formats" }).click();
    await expect(nav).toBeHidden();
    await expect(page).toHaveURL(/#formats$/);
    await page.getByRole("button", { name: "Open menu" }).click();
    await nav.getByRole("link", { name: "Create account" }).click();
    await page.waitForURL("**/signup");
    con.assertClean();
  });

  for (const path of ["/help", "/data-sources", "/privacy", "/terms", "/login", "/signup"]) {
    test(`${path} has no horizontal overflow`, async ({ page }) => {
      const con = await setupPage(page);
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      con.assertClean();
    });
  }

  test("studio works on a phone: generate, collapse the panel, export", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/studio");
    await generateSite(page);
    const map = page.locator(".maplibregl-canvas");
    const mb = (await map.boundingBox())!;
    expect(mb.height).toBeGreaterThan(200);
    await page.getByRole("button", { name: "Collapse panel" }).click();
    await expect(page.getByRole("tabpanel")).toBeHidden();
    expect((await map.boundingBox())!.height).toBeGreaterThan(mb.height);
    await page.getByRole("button", { name: "Expand panel" }).click();
    await page.getByRole("tab", { name: "Export" }).click();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: /Download 2 formats/ }).click();
    expect((await dl).suggestedFilename()).toBe("freedom-square_terraslice.zip");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    con.assertClean();
  });

  test("dashboard and account are usable on a phone", async ({ page }) => {
    const con = await setupPage(page);
    await signUp(page);
    await expect(page.getByText("No projects yet")).toBeVisible();
    let overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.goto("/account");
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
    overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    con.assertClean();
  });
});
