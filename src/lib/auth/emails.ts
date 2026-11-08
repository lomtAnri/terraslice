import "server-only";
import { log } from "../server/log";
import { sendMail, verifyMail } from "../server/mail";
import { issueToken, tokenUrl } from "./tokens";

/** Send a confirmation link for the user's current address. A mail failure is logged, never shown as a failed sign-up. */
export async function sendVerification(user: { id: string; email: string; name: string }): Promise<boolean> {
  try {
    const token = await issueToken(user.id, "verify", user.email);
    await sendMail(verifyMail(user.email, user.name, tokenUrl("/verify-email", token)));
    return true;
  } catch (e) {
    log.error("mail.verify_failed", { userId: user.id, error: e });
    return false;
  }
}

/** Fire-and-log for notices that must not block the request (password or email changed). */
export async function notify(send: () => Promise<void>, event: string, userId: string) {
  try { await send(); } catch (e) { log.error(event, { userId, error: e }); }
}
