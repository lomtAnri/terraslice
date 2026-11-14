import { expect, test } from "@playwright/test";
import { setupPage } from "./helpers";

const PAGES = [
  { path: "/", h1: /Terrain intelligence for every site/ },
  { path: "/help", h1: "User guide" },
  { path: "/data-sources", h1: "Data sources and accuracy" },
  { path: "/privacy", h1: "Privacy" },
  { path: "/terms", h1: "Terms of use" },
  { path: "/features", h1: "Features" },
  { path: "/pricing", h1: "Pricing" },
  { path: "/contact", h1: "Contact" },
  { path: "/refunds", h1: "Refunds and cancellation" },
  { path: "/cookies", h1: "Cookies" },
  { path: "/solutions/dxf-site-plan-export", h1: "DXF site plan export" },
];

test.describe("marketing site", () => {
  for (const p of PAGES) {
    test(`${p.path} renders with metadata and no console errors`, async ({ page }) => {
      const con = await setupPage(page);
      const res = await page.goto(p.path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.h1);
      await expect(page).toHaveTitle(/TOPOLUMA/);
      expect(await page.locator('meta[name="description"]').getAttribute("content")).toBeTruthy();
      expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBeTruthy();
      await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();
      // every image has alt text or is decorative
      expect(await page.locator("img:not([alt])").count()).toBe(0);
      con.assertClean();
    });
  }

  test("every internal link resolves", async ({ page, request }) => {
    const seen = new Set<string>();
    for (const p of PAGES) {
      await page.goto(p.path);
      const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
      for (const h of hrefs) if (h.startsWith("/")) seen.add(h);
    }
    expect(seen.size).toBeGreaterThan(10);
    for (const href of seen) {
      const [path, hash] = href.split("#");
      const res = await request.get(path || "/", { maxRedirects: 5 });
      expect(res.status(), href).toBeLessThan(400);
      if (hash) {
        await page.goto(path || "/");
        await expect(page.locator(`[id="${hash}"]`), `${href} anchor`).toHaveCount(1);
      }
    }
  });

  test("landing page calls to action and navigation work", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/");
    // JSON-LD for search engines
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld["@type"] ?? ld["@graph"]?.[0]?.["@type"]).toBeTruthy();
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Formats" }).click();
    await expect(page).toHaveURL(/#formats$/);
    await expect(page.locator("#formats")).toBeInViewport();
    // FAQ disclosure
    const faq = page.locator("#faq details").first();
    await faq.locator("summary").click();
    await expect(faq).toHaveAttribute("open", "");
    await page.getByRole("link", { name: "Create a free account" }).first().click();
    await page.waitForURL("**/signup");
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    // Back returns to the landing page even though the previous entry was an in-page link
    await page.goBack();
    await expect(page).toHaveURL(/\/#formats$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Terrain intelligence/);
    await page.goForward();
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await page.goBack();
    await page.getByRole("link", { name: /Open the studio/ }).first().click();
    await page.waitForURL("**/studio");
    await expect(page.getByText("Where is your site?")).toBeVisible();
    con.assertClean();
  });

  test("guide table of contents, skip link and history", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/help");
    await page.getByRole("link", { name: "Importing into CAD and BIM" }).click();
    await expect(page).toHaveURL(/#cad$/);
    await expect(page.locator("#cad")).toBeInViewport();
    await page.getByRole("link", { name: "studio", exact: true }).first().click();
    await page.waitForURL("**/studio");
    await page.goBack();
    await expect(page).toHaveURL(/\/help#cad$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("User guide");
    // keyboard users can skip the navigation
    await page.goto("/help");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    con.assertClean();
  });

  test("theme toggle switches and persists", async ({ page }) => {
    await setupPage(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const html = page.locator("html");
    await page.getByRole("button", { name: /Theme: system/ }).click();
    await expect(html).not.toHaveClass(/dark/);
    await page.getByRole("button", { name: /Theme: light/ }).click();
    await expect(html).toHaveClass(/dark/);
    await page.reload();
    await expect(html).toHaveClass(/dark/);
    await expect(page.getByRole("button", { name: /Theme: dark/ })).toBeVisible();
  });

  test("unknown pages return a branded 404", async ({ page }) => {
    const con = await setupPage(page);
    const res = await page.goto("/no-such-page");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "This page is off the map" })).toBeVisible();
    await page.getByRole("link", { name: "Go home" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    con.assertClean();
  });

  test("robots, sitemap, icon and social image are served", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.ok()).toBeTruthy();
    expect(await robots.text()).toContain("Disallow: /api/");
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBeTruthy();
    expect(await sitemap.text()).toContain("/studio</loc>");
    const og = await request.get("/opengraph-image");
    expect(og.ok()).toBeTruthy();
    expect(og.headers()["content-type"]).toContain("image/png");
    const icon = await request.get("/icon.svg");
    expect(icon.ok()).toBeTruthy();
    const health = await request.get("/api/health");
    expect(health.ok()).toBeTruthy();
  });

  test("security headers are set", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBeTruthy();
    expect(h["x-powered-by"]).toBeUndefined();
  });
});
