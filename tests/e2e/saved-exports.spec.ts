import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ObjectStore } from "../../src/lib/storage/s3";
import { fillQuota, generateSite, savedRows, setupPage, signUp } from "./helpers";

/**
 * Saved exports: "Save to my files" next to every download keeps the generated file in object
 * storage (R2), the dashboard lists, downloads, renames, links and deletes them, and nobody sees
 * another user's files. Run with E2E_R2_ENDPOINT (a local S3-compatible server).
 */
const R2 = process.env.E2E_R2_ENDPOINT;
const store = R2 ? new ObjectStore({ endpoint: R2, bucket: process.env.E2E_R2_BUCKET ?? "ts-test", accessKeyId: "test", secretAccessKey: "test" }) : null;
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/** Wait until the user has n saved files (toasts from earlier saves may still be on screen). */
async function savedCount(email: string, n: number) {
  await expect.poll(async () => (await savedRows(email)).saved.length, { timeout: 60_000 }).toBe(n);
}

test.describe("saved exports", () => {
  test.skip(!store, "needs object storage (E2E_R2_ENDPOINT)");

  test("saves from all five export places, without changing the downloads", async ({ page }) => {
    test.setTimeout(300_000);
    const con = await setupPage(page);
    const me = await signUp(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByLabel("Project name").fill("Saved files study");
    await page.keyboard.press("Control+s");
    await expect(page.getByText("Project saved")).toBeVisible({ timeout: 60_000 });

    // 1. site model: two formats make one ZIP; the download still works as before
    await page.getByRole("tab", { name: "Export" }).click();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: /^Download 2 formats/ }).click();
    expect((await dl).suggestedFilename()).toBe("saved-files-study_terraslice.zip");
    await page.getByRole("button", { name: "Save the .zip to my files" }).click();
    await savedCount(me.email, 1);

    // 2. a section, saved as CSV
    await page.getByRole("tab", { name: "Sections" }).click();
    await page.getByRole("button", { name: "Draw a section" }).click();
    const box = (await page.locator(".maplibregl-canvas").boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.45);
    await expect(page.getByText(/^Section A–A′/)).toBeVisible();
    await page.getByRole("button", { name: "Save CSV to my files" }).click();
    await savedCount(me.email, 2);

    // 3. the sun study sheet
    await page.getByRole("tab", { name: "Sun" }).click();
    const sun = page.getByRole("tabpanel", { name: "Sun" });
    await expect(sun.getByRole("button", { name: "Download insolation sheet" })).toBeEnabled({ timeout: 90_000 });
    await sun.getByRole("button", { name: "Save to my files" }).click();
    await savedCount(me.email, 3);

    // 4. the analysis sheet
    await page.getByRole("tab", { name: "Analysis" }).click();
    const analysis = page.getByRole("tabpanel", { name: "Analysis" });
    await analysis.getByRole("button", { name: "Save to my files" }).click();
    await savedCount(me.email, 4);

    // 5. the site plan
    await page.getByRole("tab", { name: "Plan" }).click();
    const plan = page.getByRole("tabpanel", { name: "Plan" });
    await plan.getByRole("button", { name: "Save to my files" }).click();
    await savedCount(me.email, 5);

    const { saved, pending } = await savedRows(me.email);
    expect(saved.map((r) => r.kind)).toEqual(["site", "section", "sun", "analysis", "plan"]);
    expect(saved.map((r) => r.ext)).toEqual(["zip", "csv", "pdf", "pdf", "pdf"]);
    expect(pending).toBe(0);
    const projectId = /\/studio\/([0-9a-f-]{36})/.exec(page.url())![1];
    for (const r of saved) {
      expect(r.project_id).toBe(projectId);
      expect(r.object_key.startsWith(`users/${r.user_id}/exports/`)).toBe(true);
      const obj = await store!.get(r.object_key);
      expect(obj.byteLength).toBe(r.size_bytes);
      expect(sha(obj)).toBe(r.sha256);
    }
    con.assertClean();
  });

  test("lists, downloads, renames, links, unlinks and deletes saved files", async ({ page }) => {
    test.setTimeout(180_000);
    const con = await setupPage(page);
    const me = await signUp(page);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByLabel("Project name").fill("Linking study");
    await page.keyboard.press("Control+s");
    await expect(page.getByText("Project saved")).toBeVisible({ timeout: 60_000 });
    await page.getByRole("tab", { name: "Export" }).click();
    await page.getByRole("button", { name: "Save the .zip to my files" }).click();
    await savedCount(me.email, 1);
    const [row] = (await savedRows(me.email)).saved;

    await page.goto("/dashboard");
    const files = page.getByTestId("saved-files");
    const item = files.getByTestId("saved-file");
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("linking-study_terraslice.zip");
    await expect(item).toContainText("Linking study");
    await expect(files.getByTestId("saved-usage")).toContainText(/of 1\.00 GB used · 1 file/);

    // download: a short-lived link straight from storage, the same bytes
    const link = await (await page.request.get(`/api/saved-exports/${row.id}/download`)).json() as { url: string };
    expect(link.url).toContain("X-Amz-Expires=300");
    const body = new Uint8Array(await (await page.request.get(link.url)).body());
    expect(sha(body)).toBe(row.sha256);

    // rename
    await files.getByRole("button", { name: /^Rename / }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("Tender set A");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(item).toContainText("Tender set A");

    // unlink, filter by unlinked, link again
    await files.getByRole("button", { name: "Unlink Tender set A" }).click();
    await expect(item).toContainText("Unlinked");
    await files.getByLabel("Filter saved files by project").selectOption("none");
    await expect(item).toHaveCount(1);
    await files.getByRole("button", { name: "Link Tender set A to a project" }).click();
    await page.getByRole("dialog").getByLabel("Project").selectOption({ label: "Linking study" });
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(item).toHaveCount(0); // no longer unlinked
    await files.getByLabel("Filter saved files by project").selectOption("");
    await expect(item).toContainText("Linking study");
    await files.getByLabel("Filter saved files by format").selectOption("pdf");
    await expect(item).toHaveCount(0);
    await files.getByLabel("Filter saved files by format").selectOption("zip");
    await expect(item).toHaveCount(1);

    // deleting the project keeps the file, unlinked
    await page.getByRole("button", { name: "Actions for Linking study" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("dialog", { name: "Delete this project?" }).getByRole("button", { name: "Delete project" }).click();
    await expect(item).toContainText("Unlinked");
    expect((await savedRows(me.email)).saved[0].project_id).toBeNull();
    expect((await store!.head(row.object_key))?.size).toBe(row.size_bytes);

    // delete the file: record and object go
    await files.getByRole("button", { name: "Delete Tender set A" }).click();
    await page.getByRole("dialog", { name: "Delete this saved file?" }).getByRole("button", { name: "Delete file" }).click();
    await expect(item).toHaveCount(0);
    expect((await savedRows(me.email)).saved).toHaveLength(0);
    await expect.poll(() => store!.head(row.object_key)).toBeNull();
    con.assertClean();
  });

  test("keeps users apart, enforces the limits on the server and leaves nothing behind on failure", async ({ page, browser }) => {
    test.setTimeout(180_000);
    await setupPage(page);
    const a = await signUp(page, "Owner A");
    // A saves a small file straight through the API (the same calls the studio makes)
    const bytes = new TextEncoder().encode("0,1\n2,3\n");
    const start = await (await page.request.post("/api/saved-exports/upload", { data: { fileName: "a.csv", kind: "section", formats: ["section-csv"], size: bytes.length, sha256: sha(bytes) } })).json() as { id: string; url: string; headers: Record<string, string> };
    expect((await page.request.put(start.url, { data: Buffer.from(bytes), headers: start.headers })).ok()).toBe(true);
    const done = await page.request.post("/api/saved-exports/upload/complete", { data: { id: start.id } });
    expect(done.status()).toBe(201);
    const fileA = (await done.json() as { file: { id: string } }).file.id;
    const projA = (await (await page.request.post("/api/projects", { data: { name: "A's project", area: { center: [44.8, 41.69], width: 300, height: 300 }, settings: {}, sections: [] } })).json() as { project?: { id: string } }).project?.id;

    // B cannot see, download, change, link or delete A's file, nor link to A's project
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();
    await setupPage(pageB);
    await signUp(pageB, "Other B");
    const listB = await (await pageB.request.get("/api/saved-exports")).json() as { files: unknown[] };
    expect(listB.files).toHaveLength(0);
    expect((await pageB.request.get(`/api/saved-exports/${fileA}/download`)).status()).toBe(404);
    expect((await pageB.request.patch(`/api/saved-exports/${fileA}`, { data: { name: "mine now" } })).status()).toBe(404);
    expect((await pageB.request.delete(`/api/saved-exports/${fileA}`)).status()).toBe(404);
    expect((await pageB.request.post("/api/saved-exports/upload/complete", { data: { id: start.id } })).status()).toBe(404);
    if (projA) {
      expect((await pageB.request.post("/api/saved-exports/upload", { data: { fileName: "b.csv", kind: "section", formats: ["section-csv"], size: 5, sha256: "a".repeat(64), projectId: projA } })).status()).toBe(404);
    }
    // and without signing in, nothing at all
    const anon = await browser.newContext();
    expect((await anon.request.get(`${process.env.E2E_BASE_URL ?? "http://localhost:3200"}/api/saved-exports/${fileA}/download`)).status()).toBe(401);
    await anon.close();
    await ctxB.close();
    expect((await savedRows(a.email)).saved.map((r) => r.name)).toEqual(["a.csv"]);

    // failures leave nothing behind: bytes other than announced, or a save that was never uploaded
    const begin = (fileName: string, size: number, hash: string) => page.request.post("/api/saved-exports/upload", { data: { fileName, kind: "section", formats: ["section-csv"], size, sha256: hash } });
    const wrong = await (await begin("bad.csv", 8, sha(new TextEncoder().encode("12345678")))).json() as { id: string; url: string; headers: Record<string, string> };
    expect((await page.request.put(wrong.url, { data: Buffer.from("abcdefgh"), headers: wrong.headers })).ok()).toBe(true);
    expect((await page.request.post("/api/saved-exports/upload/complete", { data: { id: wrong.id } })).status()).toBe(422);
    const never = await (await begin("never.csv", 8, "b".repeat(64))).json() as { id: string };
    expect((await page.request.post("/api/saved-exports/upload/complete", { data: { id: never.id } })).status()).toBe(422);
    const after = await savedRows(a.email);
    expect(after.saved.map((r) => r.name)).toEqual(["a.csv"]);
    expect(after.pending).toBe(0);
    for (const id of [wrong.id, never.id]) {
      const key = `users/${after.saved[0].user_id}/exports/${id}/`;
      expect((await store!.head(`${key}bad.csv`))).toBeNull();
      expect((await store!.head(`${key}never.csv`))).toBeNull();
    }

    // multipart: 12 MB in 5 MB parts (the server is started with STORAGE_PART_SIZE / STORAGE_SINGLE_PUT_MAX for this)
    const blob = new Uint8Array(12 * 1024 * 1024);
    for (let i = 0; i < blob.length; i += 4096) blob[i] = (i / 4096) % 251;
    const mp = await (await page.request.post("/api/saved-exports/upload", { data: { fileName: "model.zip", kind: "site", formats: ["dxf2d"], size: blob.length, sha256: sha(blob) } })).json() as { id: string; mode: string; parts: { n: number; start: number; end: number; url: string }[] };
    expect(mp.mode).toBe("multipart");
    expect(mp.parts.length).toBeGreaterThan(1);
    for (const part of mp.parts) expect((await page.request.put(part.url, { data: Buffer.from(blob.subarray(part.start, part.end)) })).ok()).toBe(true);
    expect((await page.request.post("/api/saved-exports/upload/complete", { data: { id: mp.id } })).status()).toBe(201);
    const big = (await savedRows(a.email)).saved.find((r) => r.name === "model.zip")!;
    expect(big.size_bytes).toBe(blob.length);
    expect(sha(await store!.get(big.object_key))).toBe(sha(blob));

    // limits, checked on the server: 100 MB per file, known file types, 1 GB in all
    const tooBig = await page.request.post("/api/saved-exports/upload", { data: { fileName: "huge.zip", kind: "site", formats: ["dxf2d"], size: 100 * 1024 * 1024 + 1, sha256: "a".repeat(64) } });
    expect(tooBig.status()).toBe(413);
    expect((await page.request.post("/api/saved-exports/upload", { data: { fileName: "x.exe", kind: "site", formats: ["dxf2d"], size: 10, sha256: "a".repeat(64) } })).status()).toBe(415);
    await fillQuota(a.email, 1024 * 1024 * 1024 - 13 * 1024 * 1024);
    const full = await begin("more.csv", 2 * 1024 * 1024, "a".repeat(64));
    expect(full.status()).toBe(413);
    expect(((await full.json()) as { error: { fields?: { quota?: string } } }).error.fields?.quota).toBe("full");
    // the dashboard shows it and offers to delete older files
    await page.goto("/dashboard");
    await expect(page.getByTestId("saved-files")).toContainText("Almost full");

    // deleting the account deletes every saved file with it
    const keys = (await savedRows(a.email)).saved.filter((r) => r.object_key.includes("/exports/")).map((r) => r.object_key);
    expect(keys.length).toBe(2);
    expect((await page.request.delete("/api/account", { data: { password: a.password } })).ok()).toBe(true);
    expect((await savedRows(a.email)).saved).toHaveLength(0);
    for (const k of keys) expect(await store!.head(k)).toBeNull();
  });
});

test.describe("saved exports without object storage", () => {
  test.skip(!!store, "only when the server has no object storage");

  test("hides Save and keeps the downloads", async ({ page }) => {
    const con = await setupPage(page);
    await signUp(page);
    const summary = await (await page.request.get("/api/saved-exports?summary=1")).json() as { enabled: boolean };
    expect(summary.enabled).toBe(false);
    await page.goto("/studio");
    await generateSite(page);
    await page.getByRole("tab", { name: "Export" }).click();
    await expect(page.getByRole("button", { name: /^Download 2 formats/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /to my files/ })).toHaveCount(0);
    await page.goto("/dashboard");
    await expect(page.getByTestId("saved-files")).toContainText("Saving files is not available on this server");
    con.assertClean();
  });
});
