import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { notify } from "@/lib/auth/emails";
import { assertNotBreached } from "@/lib/auth/breached";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { destroyOtherSessions } from "@/lib/auth/session";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, readJson, route } from "@/lib/server/http";
import { passwordChangedMail, sendMail } from "@/lib/server/mail";
import { passwordChangeSchema } from "@/lib/validation";

export const POST = route(async (req) => {
  const { user, sessionId } = await requireApiUser();
  const body = await readJson(req, passwordChangeSchema);
  await assertNotLimited("password", `user:${user.id}`, 8, 15, "Too many attempts. Wait 15 minutes and try again.");
  if (!(await verifyPassword(body.currentPassword, user.passwordHash))) {
    await recordAttempt("password", [`user:${user.id}`], false);
    throw new HttpError(403, "Your current password is not correct.", { currentPassword: "This password is not correct" });
  }
  await assertNotBreached(body.newPassword, "newPassword");
  await db().update(schema.users).set({ passwordHash: await hashPassword(body.newPassword), updatedAt: new Date() }).where(eq(schema.users.id, user.id));
  await destroyOtherSessions(user.id, sessionId);
  await notify(() => sendMail(passwordChangedMail(user.email, user.name)), "mail.password_changed_failed", user.id);
  return json({ ok: true });
});
