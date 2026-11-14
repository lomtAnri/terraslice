import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { notify } from "@/lib/auth/emails";
import { verifyPassword } from "@/lib/auth/password";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { destroySession, toPublic } from "@/lib/auth/session";
import { cancelEmailChange, issueToken, tokenUrl } from "@/lib/auth/tokens";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, readJson, route } from "@/lib/server/http";
import { projectObjectKeys } from "@/lib/server/project-files";
import { userExportKeys } from "@/lib/server/saved-exports";
import { deleteObjects } from "@/lib/server/storage";
import { emailChangeConfirmMail, emailChangeRequestedMail, mailReachable, sendMail } from "@/lib/server/mail";
import { deleteAccountSchema, profileSchema } from "@/lib/validation";

/**
 * Update the profile. The name changes at once. A new email address does not: the account keeps its
 * current address until the link sent to the new one is opened (so a typo or a stolen session cannot
 * move the account away), and the current address is told about the request.
 */
export const PATCH = route(async (req) => {
  const { user } = await requireApiUser();
  const body = await readJson(req, profileSchema);
  const changing = body.email !== user.email;
  if (changing) {
    // a stolen session must not be enough to move the account to another address
    await assertNotLimited("password", `user:${user.id}`, 8, 15, "Too many attempts. Wait 15 minutes and try again.");
    if (!body.currentPassword) throw new HttpError(400, "Enter your current password to change the email address.", { currentPassword: "Enter your current password" });
    if (!(await verifyPassword(body.currentPassword, user.passwordHash))) {
      await recordAttempt("password", [`user:${user.id}`], false);
      throw new HttpError(403, "Your current password is not correct.", { currentPassword: "This password is not correct" });
    }
    const taken = await db().select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.email, body.email), ne(schema.users.id, user.id))).limit(1);
    if (taken.length) throw new HttpError(409, "Another account already uses this email.", { email: "Another account already uses this email" });
    // without a way to deliver the confirmation link the change could never be completed
    if (!mailReachable()) throw new HttpError(503, "Changing the email address needs email delivery, which is not connected on this server yet. Your address was not changed.", { email: "Email delivery is not connected yet, so the address cannot be changed" });
    // at most a few confirmation mails an hour, so the form cannot be used to send mail to strangers
    await assertNotLimited("email-change", `user:${user.id}`, 5, 60, "Several confirmation links were sent already. Wait an hour and try again.");
    await recordAttempt("email-change", [`user:${user.id}`], false);
  }
  const [u] = await db().update(schema.users).set({ name: body.name, updatedAt: new Date() }).where(eq(schema.users.id, user.id)).returning();
  let pendingEmail: string | null = null;
  if (changing) {
    const token = await issueToken(user.id, "email-change", body.email);
    pendingEmail = body.email;
    try {
      await sendMail(emailChangeConfirmMail(body.email, u.name, tokenUrl("/confirm-email", token)));
    } catch {
      await cancelEmailChange(user.id);
      throw new HttpError(502, "The confirmation email could not be sent right now. Please try again later.");
    }
    await notify(() => sendMail(emailChangeRequestedMail(user.email, u.name, body.email)), "mail.email_change_requested_failed", u.id);
  }
  return json({ user: toPublic(u), pendingEmail, delivers: mailReachable() });
});

export const DELETE = route(async (req) => {
  const { user } = await requireApiUser();
  const body = await readJson(req, deleteAccountSchema);
  if (!(await verifyPassword(body.password, user.passwordHash))) throw new HttpError(403, "That password is not correct.", { password: "That password is not correct" });
  // stored files of every project go too (the database cascade does not reach the bucket)
  const keys: string[] = [];
  for (const pr of await db().select({ id: schema.projects.id }).from(schema.projects).where(eq(schema.projects.userId, user.id))) {
    keys.push(...(await projectObjectKeys(pr.id, "all")));
  }
  keys.push(...(await userExportKeys(user.id)));
  await db().delete(schema.users).where(eq(schema.users.id, user.id));
  await deleteObjects(keys);
  await destroySession();
  return json({ ok: true });
});
