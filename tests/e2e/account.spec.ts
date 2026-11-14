import { expect, test } from "@playwright/test";
import { DEFAULT_SETTINGS } from "../../src/lib/settings";
import { latestMail, localPath, mailCount, projectExists, setupPage, signUp, uniqueEmail } from "./helpers";

test.describe("account settings", () => {
  test("updates the profile and rejects an email that is taken", async ({ page, browser }) => {
    const con = await setupPage(page);
    // another account whose email we will try to take
    const otherCtx = await browser.newContext();
    const other = await signUp(await otherCtx.newPage());
    await otherCtx.close();

    await signUp(page, "Ada Planner");
    await page.goto("/account");
    const save = page.getByRole("button", { name: "Save changes" });
    await expect(save).toBeDisabled();

    await page.getByLabel("Name").fill("");
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByText("Enter your name")).toBeVisible();

    await page.getByLabel("Name").fill("Ada Lovelace");
    await page.getByLabel("Email").fill(other.email);
    // a new address needs the current password: a stolen session is not enough to move the account
    await save.click();
    await expect(page.getByText("Enter your current password")).toBeVisible();
    await page.getByLabel("Password to confirm the change").fill("not my password");
    await save.click();
    await expect(page.getByText("This password is not correct")).toBeVisible();
    await page.getByLabel("Password to confirm the change").fill("correct horse 1");
    await save.click();
    await expect(page.getByText("Another account already uses this email")).toBeVisible();

    // the account does not move until the new address is confirmed
    const fresh = uniqueEmail();
    const before = await page.evaluate(() => fetch("/api/auth/session").then((r) => r.json()));
    await page.getByLabel("Email").fill(fresh.toUpperCase());
    await save.click();
    await expect(page.getByText("Confirm the new address")).toBeVisible();
    await expect(page.getByLabel("Password to confirm the change")).toBeHidden();
    await expect(page.getByTestId("pending-email")).toContainText(fresh);
    await expect(page.getByLabel("Email")).toHaveValue(before.user.email);
    await page.reload();
    await expect(page.getByLabel("Name")).toHaveValue("Ada Lovelace");
    await expect(page.getByLabel("Email")).toHaveValue(before.user.email);
    await expect(page.getByTestId("pending-email")).toContainText(fresh);
    // the current address is told; the new one gets the link
    const notice = await latestMail(before.user.email, /Email change requested/);
    expect(notice.text).toContain(fresh.replace(/^(.).*(@.*)$/, "$1***$2"));
    const mail = await latestMail(fresh, /Confirm your new email/);
    expect(mail.link).toContain("/confirm-email?token=");
    expect(mail.html).toContain("Use this address");
    expect(mail.html).toContain("/email/topoluma-mark.png");

    await page.goto(localPath(mail.link!));
    await expect(page.getByTestId("confirm-email-ok")).toContainText(fresh);
    await page.goto("/account");
    await expect(page.getByLabel("Email")).toHaveValue(fresh);
    await expect(page.getByTestId("email-status")).toContainText("is confirmed");
    await expect(page.getByTestId("pending-email")).toHaveCount(0);
    await page.getByRole("button", { name: "Account menu for Ada Lovelace" }).click();
    await expect(page.getByRole("menu").getByText(fresh)).toBeVisible();
    // the old address hears that the change happened; the link works only once
    await latestMail(before.user.email, /email address was changed/);
    const again = await page.evaluate((token) => fetch("/api/auth/confirm-email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) }).then((r) => r.status), new URL(mail.link!).searchParams.get("token"));
    expect(again).toBe(400);
    con.assertClean();
  });

  test("cancels a pending email change", async ({ page }) => {
    const con = await setupPage(page);
    const me = await signUp(page, "Carl Cancel");
    await page.goto("/account");
    const target = uniqueEmail();
    await page.getByLabel("Email").fill(target);
    await page.getByLabel("Password to confirm the change").fill(me.password);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByTestId("pending-email")).toContainText(target);
    const mail = await latestMail(target, /Confirm your new email/);
    await page.getByRole("button", { name: "Cancel change" }).click();
    await expect(page.getByText("Email change cancelled")).toBeVisible();
    await expect(page.getByTestId("pending-email")).toHaveCount(0);
    // the link no longer works and the account keeps its address
    await page.goto(localPath(mail.link!));
    await expect(page.getByText("We could not change your email")).toBeVisible();
    await page.goto("/account");
    await expect(page.getByLabel("Email")).toHaveValue(me.email);
    expect(await mailCount(target)).toBe(1);
    con.assertClean();
  });

  test("changes the password and signs out other devices", async ({ page, browser }) => {
    const con = await setupPage(page);
    const me = await signUp(page);

    // a second device signed in to the same account
    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    await page2.goto("/login");
    await page2.getByLabel("Email").fill(me.email);
    await page2.getByLabel("Password", { exact: true }).fill(me.password);
    await page2.getByRole("button", { name: "Sign in", exact: true }).click();
    await page2.waitForURL("**/dashboard");

    await page.goto("/account");
    const list = page.getByTestId("session-list");
    await expect(list.locator("li")).toHaveCount(2);
    await expect(list.getByText("This device")).toHaveCount(1);
    await page.getByRole("button", { name: "Sign out other devices" }).click();
    await expect(page.getByText("Signed out of other devices")).toBeVisible();
    await expect(list.locator("li")).toHaveCount(1);
    await expect(list.getByText("This device")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out other devices" })).toBeDisabled();
    await page2.goto("/dashboard");
    await page2.waitForURL(/\/login\?next=/);

    // password change validation
    await page.getByLabel("Current password").fill("wrong password");
    await page.getByLabel("New password").fill("short");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Use at least 8 characters")).toBeVisible();
    await page.getByLabel("New password").fill(me.password);
    await page.getByLabel("Current password").fill(me.password);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Choose a password different from the current one")).toBeVisible();
    await page.getByLabel("Current password").fill("wrong password");
    await page.getByLabel("New password").fill("brand new pass 2");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("This password is not correct")).toBeVisible();
    await page.getByLabel("Current password").fill(me.password);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Password changed")).toBeVisible();
    await expect(page.getByLabel("Current password")).toHaveValue("");

    // this device stays signed in; the new password works elsewhere, the old one does not
    await page.reload();
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
    await page2.getByLabel("Email").fill(me.email);
    await page2.getByLabel("Password", { exact: true }).fill(me.password);
    await page2.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page2.getByRole("alert").filter({ hasText: "don't match" })).toBeVisible();
    await page2.getByLabel("Password", { exact: true }).fill("brand new pass 2");
    await page2.getByRole("button", { name: "Sign in", exact: true }).click();
    await page2.waitForURL("**/dashboard");
    await ctx2.close();
    con.assertClean();
  });

  test("signs out one device, then everywhere", async ({ page, browser }) => {
    const con = await setupPage(page);
    const me = await signUp(page);
    const signIn = async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      await p.goto("/login");
      await p.getByLabel("Email").fill(me.email);
      await p.getByLabel("Password", { exact: true }).fill(me.password);
      await p.getByRole("button", { name: "Sign in", exact: true }).click();
      await p.waitForURL("**/dashboard");
      return { ctx, p };
    };
    const a = await signIn(), b = await signIn();
    await page.goto("/account");
    const list = page.getByTestId("session-list");
    await expect(list.locator("li")).toHaveCount(3);
    // end one other device by its row
    const other = list.locator("li").filter({ hasNotText: "This device" }).first();
    await other.getByRole("button", { name: /^Sign out/ }).click();
    await expect(page.getByText("Device signed out")).toBeVisible();
    await expect(list.locator("li")).toHaveCount(2);
    const status = async (p: typeof page) => p.evaluate(() => fetch("/api/account/sessions").then((r) => r.status));
    const left = [await status(a.p), await status(b.p)].sort();
    expect(left).toEqual([200, 401]);
    // everywhere, including this browser
    await page.getByRole("button", { name: "Sign out everywhere" }).click();
    await page.waitForURL(/\/login/);
    expect(await status(a.p)).toBe(401);
    expect(await status(b.p)).toBe(401);
    expect(await status(page)).toBe(401);
    await a.ctx.close(); await b.ctx.close();
    con.assertClean();
  });

  test("deletes the account and its projects after confirming the password", async ({ page }) => {
    const con = await setupPage(page);
    const me = await signUp(page);
    // a project to make sure it goes too
    const created = await page.evaluate(async (settings) => {
      const r = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Temp", area: { center: [44.8015, 41.6938], width: 500, height: 500 }, settings, sections: [] }),
      });
      return { status: r.status, body: await r.json() };
    }, DEFAULT_SETTINGS);
    expect(created.status).toBe(201);
    const id = created.body.project.id as string;
    expect(await projectExists(id)).toBe(true);

    await page.goto("/account");
    await page.getByRole("button", { name: "Delete my account" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete your account?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Delete account" }).click();
    await expect(dialog.getByText("Enter your password to confirm", { exact: true })).toBeVisible();
    await dialog.getByLabel("Password").fill("wrong password");
    await dialog.getByRole("button", { name: "Delete account" }).click();
    await expect(dialog.getByText("That password is not correct")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Delete my account" }).click();
    await dialog.getByLabel("Password").fill(me.password);
    await dialog.getByRole("button", { name: "Delete account" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    await page.goto("/dashboard");
    await page.waitForURL(/\/login/);
    await page.getByLabel("Email").fill(me.email);
    await page.getByLabel("Password", { exact: true }).fill(me.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "don't match" })).toBeVisible();
    // the project went with the account
    expect(await projectExists(id)).toBe(false);
    con.assertClean();
  });
});

test.describe("dashboard pagination", () => {
  test("pages through more than one page of projects", async ({ page }) => {
    const con = await setupPage(page);
    await signUp(page);
    const statuses = await page.evaluate(async (settings) => {
      const out: number[] = [];
      for (let i = 1; i <= 14; i++) {
        const r = await fetch("/api/projects", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: `Site ${String(i).padStart(2, "0")}`, area: { center: [44.8015, 41.6938], width: 400 + i * 10, height: 400 }, settings, sections: [] }),
        });
        out.push(r.status);
      }
      return out;
    }, DEFAULT_SETTINGS);
    expect(statuses.every((s) => s === 201)).toBe(true);
    await page.reload();
    const projects = page.getByRole("region", { name: /^Projects/ });
    await page.getByLabel("Sort projects").selectOption("name");
    await expect(projects.locator("ul li a").first()).toHaveText("Site 01");
    await expect(projects.locator("ul > li")).toHaveCount(12);
    await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(projects.locator("ul > li")).toHaveCount(2);
    await expect(projects.locator("ul li a").first()).toHaveText("Site 13");
    await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
    await page.getByRole("button", { name: "Previous" }).click();
    await expect(projects.locator("ul li a").first()).toHaveText("Site 01");
    con.assertClean();
  });
});
