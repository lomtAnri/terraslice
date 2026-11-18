import { expect, test } from "@playwright/test";
import { resetRateLimits, setupPage, signUp, uniqueEmail, withDb } from "./helpers";

test.describe("authentication", () => {
  test("sign-up validates input on the client and the server", async ({ page }) => {
    const con = await setupPage(page);
    await page.goto("/signup");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter your name")).toBeVisible();
    await expect(page.getByText("Enter your email address")).toBeVisible();
    await expect(page.getByText("Use at least 8 characters")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");

    // typing clears the field's error
    await page.getByLabel("Name").fill("Ada");
    await expect(page.getByText("Enter your name")).toBeHidden();
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password", { exact: true }).fill("        x");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter a valid email address")).toBeVisible();
    await expect(page.getByText("Use at least 8 non-space characters")).toBeVisible();

    // show / hide password
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "password");
    con.assertClean();
  });

  test("the optional 'how did you hear about us' answer is stored with the account and never blocks sign-up", async ({ page, request, browser }) => {
    const con = await setupPage(page);
    const stored = (email: string) => withDb(async (sql) => (await sql`select signup_source, signup_source_other from users where email = ${email}`)[0]);
    await resetRateLimits();
    await page.goto("/signup");
    const question = page.getByLabel("How did you first hear about TOPOLUMA?");
    // optional, nothing chosen by default, and the free-text box appears only for "Other"
    await expect(question).toHaveValue("");
    await expect(page.getByLabel("Where?")).toHaveCount(0);
    await question.selectOption({ label: "Other" });
    await page.getByLabel("Where?").fill("  A talk at the Academy of Arts  ");
    const email = uniqueEmail();
    await page.getByLabel("Name").fill("Nino Source");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("correct horse 1");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard");
    expect(await stored(email)).toEqual({ signup_source: "other", signup_source_other: "A talk at the Academy of Arts" });

    // skipped: stored as null (the standard helper never touches the question)
    const other = await browser.newContext();
    const skipped = await signUp(await other.newPage());
    await other.close();
    expect(await stored(skipped.email)).toEqual({ signup_source: null, signup_source_other: null });

    // a listed answer other than "Other" keeps no free text; an unknown or tampered value is dropped, not refused
    await resetRateLimits();
    const a = uniqueEmail();
    expect((await request.post("/api/auth/signup", { data: { name: "A", email: a, password: "correct horse 1", source: "linkedin", sourceOther: "ignored" } })).status()).toBe(201);
    expect(await stored(a)).toEqual({ signup_source: "linkedin", signup_source_other: null });
    const b = uniqueEmail();
    expect((await request.post("/api/auth/signup", { data: { name: "B", email: b, password: "correct horse 1", source: "<script>", sourceOther: "x".repeat(500) } })).status()).toBe(201);
    expect(await stored(b)).toEqual({ signup_source: null, signup_source_other: null });
    con.assertClean();
  });

  test("duplicate email, wrong password and successful sign-in", async ({ page, context }) => {
    const con = await setupPage(page);
    const { email, password } = await signUp(page);
    await expect(page.getByRole("heading", { name: /Your projects|Projects/ }).first()).toBeVisible();

    // sign out via the user menu
    await page.getByRole("button", { name: /Account menu for/ }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    expect((await context.cookies()).find((c) => c.name === "ts_session")).toBeUndefined();

    // the same email cannot register twice (case-insensitive)
    await page.goto("/signup");
    await page.getByLabel("Name").fill("Someone");
    await page.getByLabel("Email").fill(email.toUpperCase());
    await page.getByLabel("Password", { exact: true }).fill("another pass 1");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("An account with this email already exists", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");

    // wrong password
    await page.getByRole("link", { name: "Sign in" }).last().click();
    await page.waitForURL("**/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("wrong password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "don't match an account" })).toBeVisible();

    // correct password; cookie is httpOnly
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/dashboard");
    const cookie = (await context.cookies()).find((c) => c.name === "ts_session");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    con.assertClean();
  });

  test("protected pages redirect to sign-in and come back afterwards", async ({ page }) => {
    const con = await setupPage(page);
    const { email, password } = await signUp(page);
    await page.context().clearCookies();
    await page.goto("/account");
    await page.waitForURL(/\/login\?next=%2Faccount/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/account");
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
    // signed-in visitors are sent away from the auth pages
    await page.goto("/login");
    await page.waitForURL("**/dashboard");
    con.assertClean();
  });

  test("open redirects are refused", async ({ page }) => {
    await setupPage(page);
    const { email, password } = await signUp(page);
    await page.context().clearCookies();
    await page.goto("/login?next=" + encodeURIComponent("//evil.example.com/x"));
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/dashboard");
    expect(new URL(page.url()).host).toBe(new URL(page.url()).host);
    expect(page.url()).not.toContain("evil.example.com");
  });

  test("the API rejects bad requests", async ({ request, baseURL }) => {
    const origin = { origin: baseURL! };
    // cross-site POST is blocked before anything else happens
    const cross = await request.post("/api/auth/login", { data: { email: "a@b.co", password: "x" }, headers: { origin: "https://evil.example.com" } });
    expect(cross.status()).toBe(403);
    // malformed JSON
    const bad = await request.post("/api/auth/login", { data: "{oops", headers: { ...origin, "content-type": "application/json" } });
    expect(bad.status()).toBe(400);
    // unauthenticated access to private APIs
    expect((await request.get("/api/projects")).status()).toBe(401);
    expect((await request.get("/api/account/sessions")).status()).toBe(401);
    // session endpoint reports a guest
    const s = await request.get("/api/auth/session");
    expect(await s.json()).toEqual({ user: null });
    // brute force is rate limited
    await resetRateLimits();
    const email = uniqueEmail();
    let limited = false;
    for (let i = 0; i < 15 && !limited; i++) {
      const r = await request.post("/api/auth/login", { data: { email, password: "wrong password" }, headers: origin });
      if (r.status() === 429) limited = true;
      else expect(r.status()).toBe(401);
    }
    expect(limited).toBe(true);
    // a forged X-Forwarded-For prefix does not reset the per-address limit
    await resetRateLimits();
    let n = 0;
    for (let i = 0; i < 40; i++) {
      const r = await request.post("/api/auth/login", { data: { email: uniqueEmail(), password: "wrong password" }, headers: { ...origin, "x-forwarded-for": `10.0.0.${i}, 203.0.113.9` } });
      if (r.status() === 429) break;
      n++;
    }
    expect(n).toBe(30);
    await resetRateLimits();
  });
});
