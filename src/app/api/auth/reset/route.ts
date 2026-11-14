import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { notify } from "@/lib/auth/emails";
import { assertNotBreached } from "@/lib/auth/breached";
import { hashPassword } from "@/lib/auth/password";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { createSession, destroyAllSessions, toPublic } from "@/lib/auth/session";
import { consumeToken } from "@/lib/auth/tokens";
import { clientIp, HttpError, json, readJson, route } from "@/lib/server/http";
import { passwordChangedMail, sendMail } from "@/lib/server/mail";
import { resetSchema } from "@/lib/validation";

/** Set a new password with a reset link. Every other session ends; this browser is signed in. */
export const POST = route(async (req) => {
  const body = await readJson(req, resetSchema);
  const ip = clientIp(req);
  await assertNotLimited("reset-use", `ip:${ip}`, 20, 60, "Too many attempts. Wait an hour and try again.");
  // checked before the link is used up, so a refused password does not cost the user the link
  await assertNotBreached(body.password);
  const t = await consumeToken(body.token, "reset");
  if (!t) {
    await recordAttempt("reset-use", [`ip:${ip}`], false);
    throw new HttpError(400, "This reset link has expired or was already used. Ask for a new one.");
  }
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, t.userId)).limit(1);
  // the account's address changed after the link was sent: the link no longer proves anything
  if (!user || user.email !== t.email) throw new HttpError(400, "This reset link is no longer valid. Ask for a new one.");
  const [u] = await db()
    .update(schema.users)
    .set({ passwordHash: await hashPassword(body.password), emailVerifiedAt: user.emailVerifiedAt ?? new Date(), updatedAt: new Date() })
    .where(eq(schema.users.id, user.id))
    .returning();
  await destroyAllSessions(user.id);
  await createSession(user.id, req.headers.get("user-agent"));
  await notify(() => sendMail(passwordChangedMail(u.email, u.name)), "mail.password_changed_failed", u.id);
  return json({ user: toPublic(u) });
});
