import { expect, test } from "@playwright/test";
import { setupPage } from "./helpers";

const PAGES = [
  { path: "/", h1: "Site analysis, contours and 3D terrain for any site." },
  { path: "/help", h1: "User guide" },
  { path: "/data-sources", h1: "Data sources and accuracy" },
  { path: "/privacy", h1: "Privacy" },
  { path: "/terms", h1: "Terms of use" },
  { path: "/features", h1: /^Features: terrain, site analysis/ },
  { path: "/pricing", h1: "Pricing" },
  { path: "/contact", h1: "Contact" },
  { path: "/refunds", h1: "Refunds and cancellation" },
  { path: "/cookies", h1: "Cookies" },
  { path: "/solutions", h1: "Terrain, contour and site analysis tools, by task" },
  { path: "/solutions/dxf-site-plan-export", h1: "DXF site plan export" },
  { path: "/solutions/elevation-profile-tool", h1: "Elevation profile and terrain section tool" },
  { path: "/solutions/massing-feasibility-study-tool", h1: "Massing and site feasibility study tool" },
  { path: "/solutions/architectural-site-analysis-software", h1: "Site analysis tool for architects" },
  { path: "/compare", h1: "Compare TOPOLUMA" },
  { path: "/compare/topoluma-vs-topoexport", h1: "TopoExport alternative: TOPOLUMA vs TopoExport, compared honestly" },
  { path: "/guides", h1: "Guides" },
  { path: "/guides/export-contour-lines-to-dxf", h1: "How to export contour lines to DXF for AutoCAD and other CAD software" },
  { path: "/guides/dem-to-dxf-contours", h1: "DEM to DXF: how elevation data becomes CAD contours" },
  { path: "/guides/terrain-ifc-revit-archicad", h1: "Bringing site terrain into Revit and ArchiCAD with IFC and DXF" },
  { path: "/guides/choosing-contour-interval", h1: "Choosing a contour interval for a site plan" },
  { path: "/guides/topographic-data-for-a-site", h1: "How to get topographic data for a site: survey, lidar or open data" },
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
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Site analysis, contours and 3D terrain/);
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
    await expect(page).toHaveTitle("Page not found · TOPOLUMA");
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
    // Google shows the favicon in results: a square ICO or PNG (not SVG), 48 px or larger, linked from the home page
    // at a stable URL that Googlebot-Image may fetch.
    const icons: [string, string][] = [
      ["/favicon.ico", "image/x-icon"], ["/favicon-48x48.png", "image/png"], ["/favicon-96x96.png", "image/png"],
      ["/icon1.png", "image/png"], ["/favicon.svg", "image/svg+xml"], ["/apple-touch-icon.png", "image/png"],
      ["/favicon-16x16.png", "image/png"], ["/favicon-32x32.png", "image/png"],
      ["/android-chrome-192x192.png", "image/png"], ["/android-chrome-512x512.png", "image/png"],
    ];
    for (const [url, type] of icons) {
      const res = await request.get(url);
      expect(res.status(), url).toBe(200);
      expect(res.headers()["content-type"], url).toContain(type);
    }
    const home = await (await request.get("/")).text();
    expect(home).toContain('<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" type="image/x-icon"/>');
    expect(home).toContain('<link rel="icon" href="/favicon-48x48.png" sizes="48x48" type="image/png"/>');
    expect(home).toContain('<link rel="icon" href="/favicon-96x96.png" sizes="96x96" type="image/png"/>');
    expect(home).toContain('<link rel="icon" href="/icon1.png" sizes="192x192" type="image/png"/>');
    expect(home).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml"/>');
    expect(home).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" type="image/png"/>');
    // one set of icons only: no leftover generated icon links with build hashes
    expect(home.match(/<link rel="(icon|apple-touch-icon)"/g)?.length).toBe(6);
    // the web app manifest lists the install icons, and each of them is served
    const manifest = await (await request.get("/manifest.webmanifest")).json();
    expect(manifest.icons.map((i: { src: string }) => i.src)).toEqual(expect.arrayContaining(["/android-chrome-192x192.png", "/android-chrome-512x512.png"]));
    for (const i of manifest.icons as { src: string }[]) expect((await request.get(i.src)).status(), i.src).toBe(200);
    // the old generated Apple icon URL still leads to the icon
    const oldApple = await request.get("/apple-icon", { maxRedirects: 0 });
    expect(oldApple.status()).toBe(308);
    expect(oldApple.headers()["location"]).toBe("/apple-touch-icon.png");
    const health = await request.get("/api/health");
    expect(health.ok()).toBeTruthy();
  });

  test("every sitemap page is indexable, with its own title, description and canonical", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
    expect(paths).toContain("/compare/topoluma-vs-topoexport");
    expect(paths).toContain("/guides/dem-to-dxf-contours");
    for (const slug of ["contour-line-generator", "3d-terrain-generator", "cad-terrain-export"]) expect(paths).toContain(`/solutions/${slug}`);
    expect(paths).not.toContain("/login");
    expect(xml).toMatch(/<lastmod>2026-11-14/);
    const titles = new Map<string, string>(), descriptions = new Map<string, string>();
    for (const path of paths) {
      const html = await (await request.get(path)).text();
      const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
      const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "";
      const canonical = /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1] ?? "";
      expect(html, `${path} is noindex`).not.toMatch(/<meta name="robots" content="[^"]*noindex/);
      expect(title, path).toBeTruthy();
      expect(description.length, `${path} description`).toBeGreaterThan(50);
      expect(new URL(canonical).pathname.replace(/\/$/, "") || "/", `${path} canonical`).toBe(path.replace(/\/$/, "") || "/");
      // share tags describe this page, not the home page, and always carry the share image
      const meta = (attr: string, key: string) => new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`).exec(html)?.[1] ?? "";
      expect(meta("property", "og:title"), `${path} og:title`).toBe(title);
      expect(meta("name", "twitter:title"), `${path} twitter:title`).toBe(title);
      expect(new URL(meta("property", "og:url")).pathname.replace(/\/$/, "") || "/", `${path} og:url`).toBe(path.replace(/\/$/, "") || "/");
      expect(meta("property", "og:image"), `${path} og:image`).toContain("/opengraph-image");
      expect(meta("name", "twitter:image"), `${path} twitter:image`).toContain("/opengraph-image");
      expect(titles.get(title), `${path} repeats the title of ${titles.get(title)}`).toBeUndefined();
      expect(descriptions.get(description), `${path} repeats the description of ${descriptions.get(description)}`).toBeUndefined();
      titles.set(title, path); descriptions.set(description, path);
    }
  });

  test("the old Vercel address sends pages to the real domain but leaves the API alone", async ({ request }) => {
    const site = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
    const old = { host: "terraslice.vercel.app" };
    const page = await request.get("/features?ref=old", { headers: old, maxRedirects: 0 });
    expect(page.status()).toBe(308);
    expect(page.headers()["location"]).toBe(`${site}/features?ref=old`);
    const home = await request.get("/", { headers: old, maxRedirects: 0 });
    expect(home.status()).toBe(308);
    expect(home.headers()["location"]).toBe(`${site}/`);
    const api = await request.get("/api/health", { headers: old, maxRedirects: 0 });
    expect(api.status()).toBe(200);
    // the real address is served as before
    expect((await request.get("/features", { maxRedirects: 0 })).status()).toBe(200);
  });

  test("the solutions hub links every solution page, and solution breadcrumbs lead back to it", async ({ page, request }) => {
    await page.goto("/solutions");
    const links = await page.locator("main a[href^='/solutions/']").evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
    const xml = await (await request.get("/sitemap.xml")).text();
    const inSitemap = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname).filter((p) => p.startsWith("/solutions/"));
    expect(inSitemap.length).toBeGreaterThanOrEqual(14);
    expect(links.sort()).toEqual(inSitemap.sort());
    expect(xml).toContain("/solutions</loc>");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Solutions" })).toHaveAttribute("href", "/solutions");
    await page.goto("/solutions/massing-feasibility-study-tool");
    const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(crumbs.getByRole("link", { name: "Solutions" })).toHaveAttribute("href", "/solutions");
    await expect(page).toHaveTitle("Massing study and site feasibility tool with FAR and coverage · TOPOLUMA");
    await expect(page.locator("section[aria-labelledby=faq] dt")).toHaveCount(6);
  });

  test("a plain-HTTP request is not redirected when the site itself runs on HTTP", async ({ request }) => {
    // the production build redirects http://topoluma.com to https (unit-tested in redirects.test.ts and checked on a
    // build with the real address); a local build must keep answering on http://localhost
    const res = await request.get("/features", { headers: { "x-forwarded-proto": "http" }, maxRedirects: 0 });
    expect(res.status()).toBe(200);
  });

  test("the studio has one page heading for screen readers and search engines", async ({ request }) => {
    const html = await (await request.get("/studio")).text();
    expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
    expect(html).toContain("TOPOLUMA studio: contours and 3D terrain for any site</h1>");
    // a main landmark, and panel headings one level below the page heading
    expect(html).toMatch(/role="main"/);
    expect(html).not.toMatch(/<h3[\s>]/);
  });

  test("main solution pages show a real screenshot, who uses it and an FAQ that matches its markup", async ({ page }) => {
    for (const [path, guide] of [["/solutions/contour-line-generator", "Guide: Export contour lines to DXF"], ["/solutions/3d-terrain-generator", "Guide: 3D print a terrain model"]] as const) {
      await page.goto(path);
      const img = page.locator("article figure img");
      await expect(img).toBeVisible();
      expect((await img.getAttribute("alt"))?.length).toBeGreaterThan(40);
      expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      await expect(page.getByRole("heading", { level: 2, name: "Who uses it, and for what" })).toBeVisible();
      const ld = (await page.locator('script[type="application/ld+json"]').evaluateAll((ss) => ss.map((x) => JSON.parse(x.textContent || "{}")))).flatMap((j) => j["@graph"] ?? [j]);
      const faq = ld.find((j) => j["@type"] === "FAQPage");
      const shown = await page.locator("section[aria-labelledby=faq] dt").allTextContents();
      expect(faq.mainEntity.map((q: { name: string }) => q.name)).toEqual(shown);
      expect(shown.length).toBeGreaterThanOrEqual(4);
      expect(ld.find((j) => j["@type"] === "HowTo").image).toContain("/images/solutions/");
      await expect(page.getByRole("link", { name: guide })).toBeVisible();
      await expect(page.getByRole("complementary").getByRole("link", { name: /Open the studio/ })).toHaveAttribute("href", "/studio");
    }
  });

  test("the elevation data and 3D printing guides are published with sources", async ({ page }) => {
    await page.goto("/guides/free-dem-elevation-data-sources");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Free DEM and elevation data: where to download it, and which one to use");
    await expect(page.getByRole("table")).toContainText("FABDEM");
    const external = page.locator('article a[href^="https://"]');
    expect(await external.count()).toBeGreaterThanOrEqual(5);
    for (const rel of await external.evaluateAll((as) => as.map((a) => a.getAttribute("rel")))) expect(rel).toContain("noopener");
    await page.goto("/guides/3d-print-terrain-model-stl");
    await expect(page.getByRole("heading", { level: 2, name: "Work out the scale first" })).toBeVisible();
    await page.goto("/data-sources");
    await expect(page.getByRole("link", { name: "guide to free DEM data" })).toHaveAttribute("href", "/guides/free-dem-elevation-data-sources");
  });

  test("pages kept out of the index do not point their canonical at the home page", async ({ request }) => {
    for (const path of ["/verify-email", "/reset-password", "/confirm-email"]) {
      const html = await (await request.get(path)).text();
      expect(html, `${path} is noindex`).toMatch(/<meta name="robots" content="[^"]*noindex/);
      expect(html, `${path} canonical`).not.toMatch(/<link rel="canonical"/);
    }
    const home = await (await request.get("/")).text();
    expect(/<title>([^<]*)<\/title>/.exec(home)?.[1]).toContain("3D terrain");
  });

  test("solution pages link to their closest topics and the footer links the main ones", async ({ page }) => {
    await page.goto("/solutions/contour-line-generator");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contour line generator");
    const related = page.locator("article ul").last();
    await expect(related.getByRole("link", { name: "Topographic map generator" })).toBeVisible();
    await expect(related.getByRole("link", { name: "DXF site plan export" })).toBeVisible();
    await expect(page.locator("footer").getByRole("link", { name: "3D terrain generator" })).toHaveAttribute("href", "/solutions/3d-terrain-generator");
  });

  test("structured data: site graph, breadcrumbs and articles", async ({ page }) => {
    const ld = async (path: string) => {
      await page.goto(path);
      return page.locator('script[type="application/ld+json"]').evaluateAll((ss) => ss.map((s) => JSON.parse(s.textContent || "{}")));
    };
    const home = await ld("/");
    const types = home.flatMap((j) => (j["@graph"] ?? [j]).map((x: { "@type": string }) => x["@type"]));
    expect(types).toEqual(expect.arrayContaining(["Organization", "WebSite", "SoftwareApplication"]));
    const cmp = (await ld("/compare/topoluma-vs-topoexport")).flatMap((j) => j["@graph"] ?? [j]);
    const crumbs = cmp.find((j) => j["@type"] === "BreadcrumbList");
    expect(crumbs.itemListElement.map((i: { name: string }) => i.name)).toEqual(["Home", "Compare", "TOPOLUMA vs TopoExport"]);
    expect(cmp.find((j) => j["@type"] === "TechArticle").dateModified).toBe("2026-11-15");
    // the questions shown on the page are the ones in the FAQ markup
    const faq = cmp.find((j) => j["@type"] === "FAQPage");
    expect(faq.mainEntity.length).toBe(5);
    await expect(page.getByRole("heading", { level: 3, name: faq.mainEntity[0].name })).toBeVisible();
    await expect(page).toHaveTitle("TopoExport alternative — TOPOLUMA vs TopoExport compared");
    await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toBeVisible();
    await expect(page.getByRole("table")).toContainText("Largest area per export");
    await expect(page.getByText("not affiliated with or endorsed by TopoExport")).toBeVisible();
    const guide = await ld("/guides/choosing-contour-interval");
    expect(guide.find((j) => j["@type"] === "TechArticle").headline).toBe("Choosing a contour interval for a site plan");
  });

  test("real social profiles are linked from the home page, the footer and the Organization data", async ({ page }) => {
    const profiles = ["https://www.instagram.com/topoluma/", "https://www.youtube.com/channel/UCEcXJuDyCj4d_jJ7YvO_iZg", "https://www.facebook.com/profile.php?id=61596647638540", "https://www.tiktok.com/@topoluma.com"];
    await page.goto("/");
    const section = page.getByTestId("social-section");
    await expect(section.getByRole("heading", { name: "Follow TOPOLUMA" })).toBeVisible();
    for (const url of profiles) {
      const link = section.locator(`a[href="${url}"]`);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      await expect(page.getByRole("contentinfo").locator(`a[href="${url}"]`)).toHaveCount(1);
    }
    const ld = await page.locator('script[type="application/ld+json"]').evaluateAll((ss) => ss.flatMap((x) => { const j = JSON.parse(x.textContent || "{}"); return j["@graph"] ?? [j]; }));
    expect(ld.find((x: { "@type": string }) => x["@type"] === "Organization").sameAs).toEqual(profiles);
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
