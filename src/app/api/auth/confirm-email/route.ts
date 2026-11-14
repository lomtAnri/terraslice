import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { notify } from "@/lib/auth/emails";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { destroyAllSessions, destroyOtherSessions, getSessionForApi, toPublic } from "@/lib/auth/session";
import { consumeToken } from "@/lib/auth/tokens";
import { clientIp, HttpError, json, readJson, route } from "@/lib/server/http";
import { emailChangedMail, sendMail } from "@/lib/server/mail";
import { verifySchema } from "@/lib/validation";

/**
 * Move the account to a new address with the link sent to it. Opening the link proves the address,
 * so it counts as confirmed. Every other session ends; the old address is told.
 */
export const POST = route(async (req) => {
  const body = await readJson(req, verifySchema);
  const ip = clientIp(req);
  await assertNotLimited("verify-use", `ip:${ip}`, 30, 60, "Too many attempts. Wait an hour and try again.");
  const t = await consumeToken(body.token, "email-change");
  if (!t) {
    await recordAttempt("verify-use", [`ip:${ip}`], false);
    throw new HttpError(400, "This link has expired, was already used or was cancelled. Change the address again from your account page.");
  }
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, t.userId)).limit(1);
  if (!user) throw new HttpError(400, "This link is no longer valid.");
  const taken = await db().select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.email, t.email), ne(schema.users.id, user.id))).limit(1);
  if (taken.length) throw new HttpError(409, "Another account started using this address in the meantime. Choose a different one.");
  let u;
  try {
    [u] = await db().update(schema.users).set({ email: t.email, emailVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(schema.users.id, user.id)).returning();
  } catch (e) {
    if (e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "23505") throw new HttpError(409, "Another account started using this address in the meantime. Choose a different one.");
    throw e;
  }
  // reset links still on their way to the old address check the address and stop working by themselves
  const current = await getSessionForApi();
  if (current && current.user.id === user.id) await destroyOtherSessions(user.id, current.sessionId);
  else await destroyAllSessions(user.id);
  if (user.email !== u.email) await notify(() => sendMail(emailChangedMail(user.email, u.name, u.email)), "mail.email_changed_failed", u.id);
  return json({ user: toPublic(u), signedIn: !!current && current.user.id === user.id });
});
