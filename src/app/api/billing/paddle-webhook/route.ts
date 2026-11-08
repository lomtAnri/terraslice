import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { parsePaddleEvent, verifyPaddleSignature } from "@/lib/billing/paddle";
import { HttpError, json, route } from "@/lib/server/http";
import { log } from "@/lib/server/log";

export const dynamic = "force-dynamic";

/**
 * Paddle Billing webhook. Inactive (404) until PADDLE_WEBHOOK_SECRET is set. Verifies the signature
 * on the raw body, ignores repeated deliveries, and stores the subscription state per user.
 */
export const POST = route(async (req) => {
  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  if (!secret) throw new HttpError(404, "Not found.");
  const raw = await req.text();
  if (raw.length > 1_000_000) throw new HttpError(413, "Too large.");
  if (!verifyPaddleSignature(raw, req.headers.get("paddle-signature"), secret)) {
    log.warn("billing.bad_signature", { provider: "paddle" });
    throw new HttpError(401, "Invalid signature.");
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { throw new HttpError(400, "Invalid JSON."); }
  const ev = parsePaddleEvent(body, { pro: process.env.PADDLE_PRICE_PRO, studio: process.env.PADDLE_PRICE_STUDIO });
  if (!ev) return json({ ok: true, ignored: true });
  // idempotency: the event id is the primary key
  const inserted = await db().insert(schema.billingEvents).values({ id: `paddle:${ev.eventId}`, provider: "paddle", type: ev.type, userId: ev.userId }).onConflictDoNothing().returning({ id: schema.billingEvents.id });
  if (!inserted.length) return json({ ok: true, duplicate: true });
  if (!ev.userId) { log.warn("billing.no_user", { eventId: ev.eventId, type: ev.type }); return json({ ok: true, ignored: true }); }
  const [user] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, ev.userId)).limit(1);
  if (!user) return json({ ok: true, ignored: true });
  const values = {
    userId: ev.userId, plan: ev.plan ?? "free", status: ev.status, provider: "paddle", providerCustomerId: ev.customerId, providerSubscriptionId: ev.subscriptionId,
    currentPeriodEnd: ev.currentPeriodEnd, cancelAtPeriodEnd: ev.cancelAtPeriodEnd, updatedAt: new Date(),
  };
  await db().insert(schema.subscriptions).values(values).onConflictDoUpdate({ target: schema.subscriptions.userId, set: values });
  log.info("billing.subscription", { userId: ev.userId, plan: values.plan, status: ev.status, type: ev.type });
  return json({ ok: true });
});
