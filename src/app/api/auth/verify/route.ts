import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { consumeToken } from "@/lib/auth/tokens";
import { clientIp, HttpError, json, readJson, route } from "@/lib/server/http";
import { verifySchema } from "@/lib/validation";

/** Confirm an email address with the link sent to it (works without being signed in). */
export const POST = route(async (req) => {
  const body = await readJson(req, verifySchema);
  const ip = clientIp(req);
  await assertNotLimited("verify-use", `ip:${ip}`, 30, 60, "Too many attempts. Wait an hour and try again.");
  const t = await consumeToken(body.token, "verify");
  if (!t) {
    await recordAttempt("verify-use", [`ip:${ip}`], false);
    throw new HttpError(400, "This confirmation link has expired or was already used. Sign in and send a new one from your account page.");
  }
  // only the address the link was sent to is confirmed
  const done = await db()
    .update(schema.users)
    .set({ emailVerifiedAt: new Date() })
    .where(and(eq(schema.users.id, t.userId), eq(schema.users.email, t.email)))
    .returning({ id: schema.users.id });
  if (!done.length) throw new HttpError(400, "Your email address changed after this link was sent. Use the newest link.");
  return json({ ok: true });
});
