import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { ObjectStore } from "../../src/lib/storage/s3";
import { fileRows, generateSite, setupPage, signUp } from "./helpers";

/**
 * Project files: kept in the database without object storage, and sent straight from the browser
 * to the bucket with it (run with E2E_R2_ENDPOINT pointing at a local S3-compatible server).
 */
const R2 = process.env.E2E_R2_ENDPOINT;
const store = R2 ? new ObjectStore({ endpoint: R2, bucket: process.env.E2E_R2_BUCKET ?? "ts-test", accessKeyId: "test", secretAccessKey: "test" }) : null;

function pointsGeojson(n: number, seed: number) {
  // random ids keep the file from compressing much, so it is large once gzip-compressed too
  let x = seed;
  const rnd = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  const hex = () => Math.floor(rnd() * 2 ** 31).toString(16).padStart(8, "0");
  const features = Array.from({ length: n }, () => ({
    type: "Feature", properties: { ref: hex() + hex() + hex() + hex() + hex() + hex() },
    geometry: { type: "Point", coordinates: [44.799 + rnd() * 0.006, 41.691 + rnd() * 0.005] },
  }));
  return JSON.stringify({ type: "FeatureCollection", features });
}

async function importFile(page: Page, name: string, body: string) {
  await page.getByTestId("import-input").setInputFiles({ name, mimeType: "application/geo+json", buffer: Buffer.from(body) });
  await expect(page.getByTestId("import-file").filter({ hasText: name })).toBeVisible({ timeout: 60_000 });
}

test("keeps imported files with the project: upload, reopen, duplicate and delete", async ({ page }) => {
  test.setTimeout(240_000);
  const con = await setupPage(page);
  const bucketCalls: string[] = [], serverPuts: string[] = [];
  page.on("request", (r) => {
    if (R2 && r.url().startsWith(R2)) bucketCalls.push(`${r.method()} ${new URL(r.url()).searchParams.has("partNumber") ? "part" : "object"}`);
    if (/\/api\/projects\/[^/]+\/files\/[^/]+$/.test(new URL(r.url()).pathname) && r.method() === "PUT") serverPuts.push(r.url());
  });
  await signUp(page);
  await page.goto("/studio");
  await generateSite(page);
  await page.getByLabel("Project name").fill("Storage study");
  await page.getByRole("tab", { name: "Layers" }).click();
  await importFile(page, "small.geojson", pointsGeojson(20, 1));
  // about 7 MB compressed: in parts with object storage (the test server uses 5 MB parts)
  await importFile(page, "large.geojson", pointsGeojson(150_000, 2));
  await page.getByRole("button", { name: /Save project/ }).click();
  await expect(page.getByText("Project saved")).toBeVisible({ timeout: 120_000 });
  const projectId = /\/studio\/([0-9a-f-]{36})$/.exec(page.url())![1];

  const rows = await fileRows(projectId);
  expect(rows.map((r) => r.name)).toEqual(["large.geojson", "small.geojson"]);
  if (store) {
    // bytes went to the bucket, never through the app server
    expect(serverPuts).toEqual([]);
    expect(bucketCalls.filter((c) => c === "PUT part").length).toBeGreaterThanOrEqual(2);
    expect(bucketCalls).toContain("PUT object");
    for (const r of rows) {
      expect(r).toMatchObject({ storage: "r2", has_data: false });
      expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect((await store.head(r.object_key!))?.size).toBe(r.stored);
    }
    expect(rows.find((r) => r.name === "large.geojson")!.stored).toBeGreaterThan(5 * 1024 * 1024);
  } else {
    for (const r of rows) expect(r).toMatchObject({ storage: "db", has_data: true });
  }

  // reopening reads the files back (from the bucket through short-lived links, checked by SHA-256)
  await page.goto(`/studio/${projectId}`);
  await page.getByRole("tab", { name: "Layers" }).click();
  await expect(page.getByTestId("import-file").filter({ hasText: "large.geojson" }).getByText("GeoJSON · 150,000 features · 1 layer")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("import-file").filter({ hasText: "small.geojson" }).getByText("GeoJSON · 20 features · 1 layer")).toBeVisible();

  // removing a file and saving drops its stored bytes
  const smallKey = rows.find((r) => r.name === "small.geojson")!.object_key;
  await page.getByRole("button", { name: "Remove small.geojson" }).click();
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
  await expect.poll(async () => (await fileRows(projectId)).map((r) => r.name)).toEqual(["large.geojson"]);
  if (store) expect(await store.head(smallKey!)).toBeNull();

  // a duplicate gets its own copies inside the bucket; deleting it removes only those
  await page.goto("/dashboard");
  const projects = page.getByRole("region", { name: /^Projects/ });
  await page.getByRole("button", { name: "Actions for Storage study" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  const copyLink = projects.getByRole("link", { name: "Storage study (copy)" });
  await expect(copyLink).toBeVisible();
  const copyId = /\/studio\/([0-9a-f-]{36})/.exec((await copyLink.getAttribute("href"))!)![1];
  const [orig] = await fileRows(projectId), [copy] = await fileRows(copyId);
  expect(copy.sha256).toBe(orig.sha256);
  if (store) {
    expect(copy.object_key).not.toBe(orig.object_key);
    expect((await store.head(copy.object_key!))?.size).toBe(copy.stored);
  }
  await page.getByRole("button", { name: "Actions for Storage study (copy)" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: "Delete this project?" }).getByRole("button", { name: "Delete project" }).click();
  await expect(copyLink).toHaveCount(0);
  if (store) {
    await expect.poll(async () => store.head(copy.object_key!)).toBeNull();
    expect((await store.head(orig.object_key!))?.size).toBe(orig.stored);
  }
  con.assertClean();
});

test("moves database files to the bucket with checks and keeps the database copy", async ({ page }) => {
  test.skip(!store, "needs object storage (E2E_R2_ENDPOINT)");
  test.setTimeout(180_000);
  const con = await setupPage(page);
  await signUp(page);
  await page.goto("/studio");
  await generateSite(page);
  await page.getByLabel("Project name").fill("Old files");
  await page.getByRole("tab", { name: "Layers" }).click();
  await importFile(page, "legacy.geojson", pointsGeojson(30, 3));
  await page.getByRole("button", { name: /Save project/ }).click();
  await expect(page.getByText("Project saved")).toBeVisible({ timeout: 60_000 });
  const projectId = /\/studio\/([0-9a-f-]{36})$/.exec(page.url())![1];
  const [uploaded] = await fileRows(projectId);

  // turn it into a file from before object storage: bytes in the database only
  const bytes = await store!.get(uploaded.object_key!);
  const res = await page.request.put(`/api/projects/${projectId}/files/${uploaded.id}`, {
    data: Buffer.from(bytes), headers: { "Content-Type": "application/gzip", "X-File-Name": "legacy.geojson", "X-File-Size": "1" },
  });
  expect(res.status()).toBe(201);
  let [row] = await fileRows(projectId);
  expect(row).toMatchObject({ storage: "db", has_data: true, object_key: null });
  expect(await store!.head(uploaded.object_key!)).toBeNull(); // the replaced object was removed

  const env = { ...process.env, DATABASE_URL: process.env.DATABASE_URL!, R2_ENDPOINT: R2!, R2_BUCKET: process.env.E2E_R2_BUCKET ?? "ts-test", R2_ACCESS_KEY_ID: "test", R2_SECRET_ACCESS_KEY: "test" };
  const run = (mode: string) => JSON.parse(/\{[\s\S]*\}/.exec(execFileSync("npx", ["tsx", "scripts/files-to-r2.ts", mode], { env, encoding: "utf8" }))![0]);
  const plan = run("--plan");
  expect(plan.inDatabase).toBeGreaterThanOrEqual(1);
  const copied = run("--copy");
  expect(copied.problems).toEqual([]);
  expect(copied.copied).toBe(plan.inDatabase);
  [row] = await fileRows(projectId);
  expect(row).toMatchObject({ storage: "r2", has_data: true, sha256: uploaded.sha256 });
  const verified = run("--verify");
  expect(verified.problems).toEqual([]);
  expect(verified.verified).toBe(verified.checked);

  // the project opens from the bucket …
  await page.goto(`/studio/${projectId}`);
  await page.getByRole("tab", { name: "Layers" }).click();
  await expect(page.getByTestId("import-file").filter({ hasText: "legacy.geojson" }).getByText("GeoJSON · 30 features · 1 layer")).toBeVisible();
  // … and, if the bucket copy is lost, from the database copy that was kept
  await store!.delete(row.object_key!);
  await page.goto(`/studio/${projectId}`);
  await page.getByRole("tab", { name: "Layers" }).click();
  await expect(page.getByTestId("import-file").filter({ hasText: "legacy.geojson" }).getByText("GeoJSON · 30 features · 1 layer")).toBeVisible();
  const rollback = run("--rollback");
  expect(rollback.rolledBack).toBeGreaterThanOrEqual(1);
  [row] = await fileRows(projectId);
  expect(row).toMatchObject({ storage: "db", has_data: true });
  con.assertClean();
});
