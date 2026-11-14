import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { issueToken, tokenUrl } from "@/lib/auth/tokens";
import { clientIp, json, readJson, route } from "@/lib/server/http";
import { log } from "@/lib/server/log";
import { mailReachable, resetMail, sendMail } from "@/lib/server/mail";
import { forgotSchema } from "@/lib/validation";

const LIMIT = "Too many reset requests. Wait an hour and try again.";

/**
 * Ask for a password reset link. The answer is the same whether or not the address has an
 * account, so the form cannot be used to find out who is registered.
 */
export const POST = route(async (req) => {
  const body = await readJson(req, forgotSchema);
  const ip = clientIp(req);
  // every request counts (recorded as "failed" so the limiter sees it)
  await assertNotLimited("reset", `ip:${ip}`, 10, 60, LIMIT);
  await assertNotLimited("reset", `email:${body.email}`, 3, 60, LIMIT);
  await recordAttempt("reset", [`ip:${ip}`, `email:${body.email}`], false);
  const [user] = await db().select().from(schema.users).where(eq(schema.users.email, body.email)).limit(1);
  if (user) {
    try {
      const token = await issueToken(user.id, "reset", user.email);
      await sendMail(resetMail(user.email, user.name, tokenUrl("/reset-password", token)));
    } catch (e) {
      // still the same answer to the visitor; the owner sees the failure in the logs
      log.error("mail.reset_failed", { userId: user.id, error: e });
    }
  }
  return json({ ok: true, delivers: mailReachable() });
});
