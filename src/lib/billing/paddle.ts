import { createHmac, timingSafeEqual } from "node:crypto";
import type { PlanId } from "./plans";

/**
 * Paddle Billing webhooks. Paddle signs each delivery with HMAC-SHA256 over `${ts}:${rawBody}` and
 * sends `Paddle-Signature: ts=<unix seconds>;h1=<hex>` (developer.paddle.com/webhooks/signature-verification).
 * The raw body must be verified before it is parsed.
 */

export function verifyPaddleSignature(rawBody: string, header: string | null, secret: string, nowS = Math.floor(Date.now() / 1000), toleranceS = 300): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(";").map((p) => p.split("=", 2) as [string, string]));
  const ts = Number(parts.ts), sigs = header.split(";").filter((p) => p.startsWith("h1=")).map((p) => p.slice(3));
  if (!Number.isFinite(ts) || !sigs.length) return false;
  if (Math.abs(nowS - ts) > toleranceS) return false;
  const expected = createHmac("sha256", secret).update(`${ts}:${rawBody}`).digest();
  return sigs.some((h) => {
    if (!/^[0-9a-f]{64}$/i.test(h)) return false;
    const got = Buffer.from(h, "hex");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export interface SubscriptionChange {
  eventId: string;
  type: string;
  userId: string | null;
  plan: PlanId | null;
  status: string;
  customerId: string | null;
  subscriptionId: string | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
}

/** Map a Paddle `subscription.*` event to our plan. Price ids come from PADDLE_PRICE_PRO / PADDLE_PRICE_STUDIO. */
export function parsePaddleEvent(body: unknown, prices: { pro?: string; studio?: string }): SubscriptionChange | null {
  const e = body as { event_id?: string; event_type?: string; data?: Record<string, unknown> };
  if (!e?.event_id || !e.event_type?.startsWith("subscription.") || !e.data) return null;
  const d = e.data as {
    id?: string; status?: string; customer_id?: string; custom_data?: { userId?: string } | null;
    items?: { price?: { id?: string } }[]; current_billing_period?: { ends_at?: string } | null;
    scheduled_change?: { action?: string } | null;
  };
  const priceIds = (d.items ?? []).map((i) => i.price?.id).filter(Boolean) as string[];
  const plan: PlanId | null = prices.studio && priceIds.includes(prices.studio) ? "studio" : prices.pro && priceIds.includes(prices.pro) ? "pro" : null;
  const uid = d.custom_data?.userId;
  return {
    eventId: e.event_id,
    type: e.event_type,
    userId: typeof uid === "string" && /^[0-9a-f-]{36}$/i.test(uid) ? uid : null,
    plan,
    status: d.status ?? "unknown",
    customerId: d.customer_id ?? null,
    subscriptionId: d.id ?? null,
    currentPeriodEnd: d.current_billing_period?.ends_at ? new Date(d.current_billing_period.ends_at) : null,
    cancelAtPeriodEnd: d.scheduled_change?.action === "cancel",
  };
}
