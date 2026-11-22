import { expect, test, type Page } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readFile } from "node:fs/promises";
import { generateSite, latestMail, setupPage, signUp } from "./helpers";

/** The old product name must never reach a customer. Internal identifiers (storage keys, bucket names) are not visible text. */
const OLD = /terra\s*-?\s*slice/i;

async function visibleBrandText(page: Page) {
  return page.evaluate(() => {
    const parts: string[] = [document.title, document.body.innerText];
    for (const m of document.querySelectorAll("meta[content]")) parts.push((m as HTMLMetaElement).content);
    for (const e of document.querySelectorAll("[alt],[aria-label],[title],[placeholder]")) {
      for (const a of ["alt", "aria-label", "title", "placeholder"]) { const v = e.getAttribute(a); if (v) parts.push(v); }
    }
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) parts.push(s.textContent ?? "");
    return parts.join("\n");
  });
}

test.describe("brand: TOPOLUMA everywhere a customer looks", () => {
  test("public, auth and error pages", async ({ page }) => {
    const pages = ["/", "/features", "/pricing", "/help", "/data-sources", "/contact", "/privacy", "/terms", "/refunds", "/cookies",
      "/compare", "/compare/topoluma-vs-topoexport", "/guides", "/guides/dem-to-dxf-contours", "/solutions/topographic-map-generator",
      "/login", "/signup", "/forgot-password", "/reset-password?token=" + "x".repeat(43), "/verify-email?token=" + "x".repeat(43),
      "/confirm-email?token=" + "x".repeat(43), "/studio", "/no-such-page"];
    for (const path of pages) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const text = await visibleBrandText(page);
      expect(text, path).not.toMatch(OLD);
      expect(await page.title(), path).toContain("TOPOLUMA");
    }
    // installable app name, icon and social image
    const manifest = await (await page.request.get("/manifest.webmanifest")).text();
    expect(manifest).toContain("TOPOLUMA");
    expect(manifest).not.toMatch(OLD);
    expect((await page.request.get("/icon.svg")).ok()).toBe(true);
    expect((await page.request.get("/opengraph-image")).headers()["content-type"]).toContain("image/png");
    expect(await (await page.request.get("/fonts/README.txt")).text()).not.toMatch(OLD);
  });

  test("signed-in pages, mobile navigation and account email", async ({ page }) => {
    await setupPage(page);
    const me = await signUp(page, "Bea Brand");
    for (const path of ["/dashboard", "/account", "/billing", "/studio"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await visibleBrandText(page), path).not.toMatch(OLD);
      expect(await page.title(), path).toContain("TOPOLUMA");
    }
    const mail = await latestMail(me.email, /Confirm your email/);
    expect(mail.subject).toContain("TOPOLUMA");
    expect(`${mail.subject}\n${mail.text}\n${mail.html}`).not.toMatch(OLD);
    // the sender display name of locally kept mail (MAIL_FROM sets it in production)
    const { readdir } = await import("node:fs/promises");
    const files = (await readdir(".scratch/e2e-outbox")).filter((f) => f.endsWith(".json"));
    const sample = JSON.parse(await readFile(`.scratch/e2e-outbox/${files[0]}`, "utf8")) as { from: string };
    expect(sample.from).toMatch(/^TOPOLUMA </);
  });

  test("mobile menu", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto("/");
    const menu = page.getByRole("button", { name: /menu/i }).first();
    if (await menu.isVisible()) await menu.click();
    expect(await visibleBrandText(page)).not.toMatch(OLD);
    await expect(page.getByRole("link", { name: /TOPOLUMA/ }).first()).toBeVisible();
    await ctx.close();
  });
});

test.describe("anonymous visitors", () => {
  test("generate and download every export format without an account", async ({ page }) => {
    const con = await setupPage(page);
    const unauthorised: string[] = [];
    page.on("response", (r) => { if (r.status() === 401 && new URL(r.url()).pathname !== "/api/auth/session") unauthorised.push(r.url()); });
    await page.goto("/studio");
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    await generateSite(page);
    await page.getByRole("tab", { name: "Export" }).click();
    const labels = ["DXF 2D", "DXF 3D", "SVG", "PDF", "STL", "OBJ", "IFC 4", "GeoJSON", "Rhino 3DM", "Revit kit", "SketchUp DAE", "glTF GLB", "LandXML", "Google Earth KML", "DEM grid", "XYZ points"];
    for (const label of labels) {
      const box = page.locator("label").filter({ hasText: new RegExp(`^${label.replace(/ /g, "\\s")}`) }).locator('input[type="checkbox"]');
      if (!(await box.isChecked())) await box.check();
    }
    // keeping files in an account is the one thing that needs signing in
    await expect(page.getByRole("button", { name: /to my files/ })).toHaveCount(0);
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: `Download ${labels.length} formats (.zip)` }).click();
    const file = await dl;
    expect(file.suggestedFilename()).toBe("freedom-square_topoluma.zip");
    const zip = unzipSync(new Uint8Array(await readFile((await file.path())!)));
    const names = Object.keys(zip).map((n) => n.replace("freedom-square_", ""));
    expect(names.sort()).toEqual([
      "3d.dxf", "README.txt", "layers.geojson", "model.obj", "model.stl", "plan.dxf", "plan.pdf", "plan.svg", "site.ifc",
      "site.3dm", "revit-toposolid.csv", "revit-instructions.txt", "model.dae", "model.glb", "terrain.xml", "google-earth.kml", "dem.asc", "dem.prj", "points.xyz",
    ].sort());
    // the Rhino file comes back from the server as a real Rhino 7 archive
    expect(strFromU8(zip["freedom-square_site.3dm"].subarray(0, 24))).toContain("3D Geometry File Format");
    const readme = strFromU8(zip["README.txt"]);
    expect(readme).toContain("Generated with TOPOLUMA");
    expect(readme).not.toMatch(OLD);
    expect(unauthorised).toEqual([]);
    con.assertClean();
  });
});
