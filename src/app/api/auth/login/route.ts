import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { dummyHash, verifyPassword } from "@/lib/auth/password";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { createSession, toPublic } from "@/lib/auth/session";
import { clientIp, HttpError, json, readJson, route } from "@/lib/server/http";
import { loginSchema } from "@/lib/validation";

const LIMIT_MSG = "Too many failed sign-in attempts. Wait 15 minutes and try again.";

export const POST = route(async (req) => {
  const body = await readJson(req, loginSchema);
  const ip = clientIp(req);
  await assertNotLimited("login", `email:${body.email}`, 8, 15, LIMIT_MSG);
  await assertNotLimited("login", `ip:${ip}`, 30, 15, LIMIT_MSG);
  const [user] = await db().select().from(schema.users).where(eq(schema.users.email, body.email)).limit(1);
  const ok = await verifyPassword(body.password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !ok) {
    await recordAttempt("login", [`email:${body.email}`, `ip:${ip}`], false);
    throw new HttpError(401, "That email and password don't match an account.");
  }
  await recordAttempt("login", [`email:${body.email}`], true);
  await createSession(user.id, req.headers.get("user-agent"));
  return json({ user: toPublic(user) });
});
