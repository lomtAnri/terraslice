import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sendVerification } from "@/lib/auth/emails";
import { assertNotBreached } from "@/lib/auth/breached";
import { hashPassword } from "@/lib/auth/password";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { createSession, toPublic } from "@/lib/auth/session";
import { clientIp, HttpError, json, readJson, route } from "@/lib/server/http";
import { signupAttribution, signupSchema } from "@/lib/validation";

export const POST = route(async (req) => {
  const body = await readJson(req, signupSchema);
  const ip = clientIp(req);
  // every sign-up counts towards the per-IP limit
  await assertNotLimited("signup", `ip:${ip}`, 10, 60, "Too many accounts were created from this network. Please try again later.");
  const existing = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, body.email)).limit(1);
  if (existing.length) throw new HttpError(409, "An account with this email already exists. Sign in instead.", { email: "An account with this email already exists" });
  await assertNotBreached(body.password);
  const passwordHash = await hashPassword(body.password);
  let user;
  try {
    // the optional "how did you hear about us" answer is stored with the account, or null when skipped
    [user] = await db().insert(schema.users).values({ email: body.email, name: body.name, passwordHash, ...signupAttribution(body) }).returning();
  } catch (e) {
    if (e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "23505")
      throw new HttpError(409, "An account with this email already exists. Sign in instead.", { email: "An account with this email already exists" });
    throw e;
  }
  await recordAttempt("signup", [`ip:${ip}`], false);
  await createSession(user.id, req.headers.get("user-agent"));
  await sendVerification(user);
  return json({ user: toPublic(user) }, 201);
});
