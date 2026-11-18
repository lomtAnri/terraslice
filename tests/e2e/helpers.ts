import { expect, type Page } from "@playwright/test";
import postgres from "postgres";
import { mockTiles } from "./fixtures";

/** Collect console errors and uncaught exceptions; assert none at the end of a test. */
export function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    // expected noise: intentionally failing fallback tiles and 4xx responses we assert on
    if (/Failed to load resource|503|401|404|409|429/.test(t)) return;
    errors.push(`console: ${t}`);
  });
  return {
    errors,
    assertClean: () => expect(errors, errors.join("\n")).toEqual([]),
  };
}

export async function setupPage(page: Page) {
  await mockTiles(page.context());
  return watchConsole(page);
}

let counter = 0;
export function uniqueEmail() {
  return `e2e-${Date.now()}-${++counter}@example.com`;
}

export async function signUp(page: Page, name = "Ada Planner", email = uniqueEmail(), password = "correct horse 1") {
  await resetRateLimits();
  await page.goto("/signup");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard");
  return { name, email, password };
}

/** Search the mock geocoder, generate the preview and wait for it. */
export async function generateSite(page: Page) {
  await page.getByLabel("Search for a place").fill("Freedom Square");
  await page.getByRole("option", { name: /Freedom Square/ }).click();
  await expect(page.getByText(/800 m × 800 m/)).toBeVisible();
  await page.getByRole("button", { name: "Generate preview" }).click();
  await expect(page.getByText(/contours · \d+ buildings/)).toBeVisible({ timeout: 45_000 });
}

export async function withDb<T>(fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for end-to-end tests");
  // the embedded database belongs to the server process; tests that need direct access require PostgreSQL
  if (url.startsWith("pglite:")) throw new Error("This test needs direct database access; run the suite against PostgreSQL");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try { return await fn(sql); } finally { await sql.end(); }
}

/** The server caches OpenStreetMap responses for 7 days; tests that depend on Overpass failing start from an empty cache. */
export const clearOsmCache = () => withDb((sql) => sql`delete from osm_cache`);

/** All tests come from one address, so reset the per-IP sign-up and sign-in limits between them (test database only). */
export const resetRateLimits = () => withDb((sql) => sql`delete from auth_attempts`);

/** Number of projects with this id still in the database. */
export const projectExists = (id: string) => withDb(async (sql) => (await sql`select 1 from projects where id = ${id}`).length > 0);

/** The newest message the server saved to its test outbox for `to` whose subject matches (MAIL_DRIVER=outbox in playwright.config). */
export async function latestMail(to: string, subject: RegExp, timeoutMs = 10_000): Promise<{ subject: string; text: string; html: string; link: string | null }> {
  const { readdir, readFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const dir = path.resolve(".scratch/e2e-outbox");
  const end = Date.now() + timeoutMs;
  for (;;) {
    const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith(".json")).sort().reverse();
    for (const n of names) {
      const m = JSON.parse(await readFile(path.join(dir, n), "utf8")) as { to: string; subject: string; text: string; html: string };
      if (m.to === to && subject.test(m.subject)) {
        const link = /https?:\/\/\S+\?token=[A-Za-z0-9_-]+/.exec(m.text)?.[0] ?? null;
        return { ...m, link };
      }
    }
    if (Date.now() > end) throw new Error(`No mail to ${to} matching ${subject}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

/** Mails saved for `to` so far (to check that nothing was sent). */
export async function mailCount(to: string): Promise<number> {
  const { readdir, readFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const dir = path.resolve(".scratch/e2e-outbox");
  let n = 0;
  for (const f of await readdir(dir).catch(() => [] as string[])) if (f.endsWith(".json") && JSON.parse(await readFile(path.join(dir, f), "utf8")).to === to) n++;
  return n;
}

/** The path and query of an emailed link, to open it on the test server whatever NEXT_PUBLIC_SITE_URL was at build time. */
export const localPath = (link: string) => { const u = new URL(link); return `${u.pathname}${u.search}`; };

export interface FileRow { id: string; name: string; storage: string; object_key: string | null; sha256: string | null; stored: number; has_data: boolean }
/** A project's stored files as the database records them. */
export const fileRows = (projectId: string) => withDb(async (sql) =>
  (await sql<FileRow[]>`select id, name, storage, object_key, sha256, stored, data is not null as has_data from project_files where project_id = ${projectId} order by name`) as FileRow[]);

export interface SavedRow { id: string; user_id: string; project_id: string | null; name: string; file_name: string; kind: string; ext: string; size_bytes: number; sha256: string; object_key: string }
/** A user's saved exports (by email), and their unfinished saves. */
export const savedRows = (email: string) => withDb(async (sql) => ({
  saved: (await sql<SavedRow[]>`select s.* from saved_exports s join users u on u.id = s.user_id where u.email = ${email.toLowerCase()} order by s.created_at`) as SavedRow[],
  pending: Number((await sql<{ n: number }[]>`select count(*)::int as n from export_uploads e join users u on u.id = e.user_id where u.email = ${email.toLowerCase()}`)[0].n),
}));
/** Pretend a user already keeps this many bytes of saved files (quota tests). */
export const fillQuota = (email: string, bytes: number) => withDb(async (sql) => {
  await sql`insert into saved_exports (user_id, name, file_name, kind, formats, ext, mime, size_bytes, sha256, object_key)
    select id, 'big.zip', 'big.zip', 'site', array['dxf2d'], 'zip', 'application/zip', ${bytes}, ${"0".repeat(64)}, 'users/test/big.zip' from users where email = ${email.toLowerCase()}`;
});
