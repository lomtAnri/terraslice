import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { notify, sendVerification } from "@/lib/auth/emails";
import { verifyPassword } from "@/lib/auth/password";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { destroySession, toPublic } from "@/lib/auth/session";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, readJson, route } from "@/lib/server/http";
import { projectObjectKeys } from "@/lib/server/project-files";
import { userExportKeys } from "@/lib/server/saved-exports";
import { deleteObjects } from "@/lib/server/storage";
import { emailChangedMail, sendMail } from "@/lib/server/mail";
import { deleteAccountSchema, profileSchema } from "@/lib/validation";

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
  }
  let u;
  try {
    [u] = await db()
      .update(schema.users)
      .set({ name: body.name, email: body.email, updatedAt: new Date(), ...(changing ? { emailVerifiedAt: null } : {}) })
      .where(eq(schema.users.id, user.id))
      .returning();
  } catch (e) {
    if (e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "23505")
      throw new HttpError(409, "Another account already uses this email.", { email: "Another account already uses this email" });
    throw e;
  }
  if (changing) {
    // reset links sent to the old address stop working (they check the address), and the old address is told
    await notify(() => sendMail(emailChangedMail(user.email, u.name, u.email)), "mail.email_changed_failed", u.id);
    await sendVerification(u);
  }
  return json({ user: toPublic(u) });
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
