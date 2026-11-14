import { expect, test } from "@playwright/test";
import { latestMail, localPath, mailCount, resetRateLimits, setupPage, signUp, uniqueEmail } from "./helpers";

test.describe("email confirmation and password reset", () => {
  test("confirms the email address with the emailed link, once", async ({ page }) => {
    const con = await setupPage(page);
    const { email } = await signUp(page, "Vera Verify");
    await expect(page.getByTestId("verify-banner")).toBeVisible();
    const mail = await latestMail(email, /Confirm your email/);
    expect(mail.link).toContain("/verify-email?token=");
    expect(mail.html).toContain("Confirm my email");

    await page.goto(localPath(mail.link!));
    await expect(page.getByTestId("verify-ok")).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByTestId("verify-banner")).toBeHidden();
    await page.goto("/account");
    await expect(page.getByTestId("email-status")).toContainText("is confirmed");

    // the link works once
    await page.goto(localPath(mail.link!));
    await expect(page.getByText(/expired or was already used/)).toBeVisible();
    con.assertClean();
  });

  test("sends the confirmation again from the account page", async ({ page }) => {
    const con = await setupPage(page);
    const { email } = await signUp(page, "Rex Resend");
    const first = await latestMail(email, /Confirm your email/);
    await page.goto("/account");
    await expect(page.getByTestId("email-status")).toContainText("not confirmed yet");
    await page.getByRole("button", { name: "Send the link again" }).click();
    await expect(page.getByText("Link sent")).toBeVisible();
    const second = await latestMail(email, /Confirm your email/);
    expect(second.link).not.toBe(first.link);
    // the older link was replaced by the new one
    await page.goto(localPath(first.link!));
    await expect(page.getByText(/expired or was already used/)).toBeVisible();
    await page.goto(localPath(second.link!));
    await expect(page.getByTestId("verify-ok")).toBeVisible();
    con.assertClean();
  });

  test("resets a forgotten password with a single-use link and signs out other devices", async ({ page, browser }) => {
    const con = await setupPage(page);
    const { email, password } = await signUp(page, "Pia Reset");
    // a second device that should be signed out by the reset
    const other = await browser.newContext();
    const op = await other.newPage();
    await op.goto("/login");
    await op.getByLabel("Email").fill(email);
    await op.getByLabel("Password", { exact: true }).fill(password);
    await op.getByRole("button", { name: "Sign in" }).click();
    await op.waitForURL("**/dashboard");

    await page.context().clearCookies();
    await resetRateLimits();
    await page.goto("/login");
    await page.getByRole("link", { name: "Forgot your password?" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await page.getByLabel("Email").fill(email.toUpperCase());
    await page.getByRole("button", { name: "Send the link" }).click();
    await expect(page.getByTestId("forgot-sent")).toBeVisible();
    const mail = await latestMail(email, /Reset your/);
    expect(mail.link).toContain("/reset-password?token=");

    await page.goto(localPath(mail.link!));
    await page.getByLabel("New password").fill("short");
    await page.getByRole("button", { name: "Save the new password" }).click();
    await expect(page.getByText("Use at least 8 characters")).toBeVisible();
    await page.getByLabel("New password").fill("a brand new secret 2");
    await page.getByRole("button", { name: "Save the new password" }).click();
    await page.waitForURL("**/dashboard?reset=1");
    await expect(page.getByText("Your new password is saved")).toBeVisible();
    // the reset proved the address, so it counts as confirmed
    await expect(page.getByTestId("verify-banner")).toBeHidden();
    await expect.poll(() => mailCount(email)).toBeGreaterThanOrEqual(3); // confirmation, reset, "password changed" notice
    await latestMail(email, /password was changed/);

    // the other device is signed out
    await op.goto("/dashboard");
    await expect(op).toHaveURL(/\/login/);
    await other.close();

    // the link cannot be used again
    await page.goto(localPath(mail.link!));
    await page.getByLabel("New password").fill("yet another secret 3");
    await page.getByRole("button", { name: "Save the new password" }).click();
    await expect(page.getByText(/expired or was already used/)).toBeVisible();

    // old password no longer works, the new one does
    await page.context().clearCookies();
    await resetRateLimits();
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That email and password don't match an account.")).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill("a brand new secret 2");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");
    con.assertClean();
  });

  test("answers the same for an unknown address and sends nothing", async ({ page, request }) => {
    const con = await setupPage(page);
    await resetRateLimits();
    const nobody = uniqueEmail();
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(nobody);
    await page.getByRole("button", { name: "Send the link" }).click();
    await expect(page.getByTestId("forgot-sent")).toBeVisible();
    await page.waitForTimeout(500);
    expect(await mailCount(nobody)).toBe(0);
    // a made-up token is refused
    const r = await request.post("/api/auth/reset", { data: { token: "x".repeat(43), password: "whatever secret 9" } });
    expect(r.status()).toBe(400);
    // more than three requests for one address within the hour are refused
    for (let i = 0; i < 3; i++) await request.post("/api/auth/forgot", { data: { email: nobody } });
    const limited = await request.post("/api/auth/forgot", { data: { email: nobody } });
    expect(limited.status()).toBe(429);
    expect(limited.headers()["retry-after"]).toBe("3600");
    con.assertClean();
  });
});
