import { sendVerification } from "@/lib/auth/emails";
import { assertNotLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, route } from "@/lib/server/http";
import { mailReachable } from "@/lib/server/mail";

/** Send the confirmation link again. */
export const POST = route(async () => {
  const { user } = await requireApiUser();
  if (user.emailVerifiedAt) return json({ ok: true, already: true });
  if (!mailReachable()) throw new HttpError(503, "Email delivery is not connected on this server yet, so the link cannot be sent. Please try again later.");
  await assertNotLimited("verify-send", `user:${user.id}`, 3, 60, "A link was sent several times already. Check your spam folder, or wait an hour.");
  await recordAttempt("verify-send", [`user:${user.id}`], false);
  if (!(await sendVerification(user))) throw new HttpError(502, "The email could not be sent right now. Please try again later.");
  return json({ ok: true, delivers: mailReachable() });
});
