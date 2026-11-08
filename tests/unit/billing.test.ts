import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parsePaddleEvent, verifyPaddleSignature } from "@/lib/billing/paddle";
import { PLANS } from "@/lib/billing/plans";

const secret = "pdl_ntfset_test_secret";
const sign = (body: string, ts: number, key = secret) => `ts=${ts};h1=${createHmac("sha256", key).update(`${ts}:${body}`).digest("hex")}`;
const event = (over: Record<string, unknown> = {}) => JSON.stringify({
  event_id: "evt_01", event_type: "subscription.updated",
  data: { id: "sub_01", status: "active", customer_id: "ctm_01", custom_data: { userId: "8f7c1a52-3b1e-4c1a-9d2e-1f0a5b6c7d8e" }, items: [{ price: { id: "pri_pro" } }], current_billing_period: { ends_at: "2026-12-09T00:00:00Z" }, scheduled_change: null, ...over },
});

describe("Paddle webhooks", () => {
  it("accept a correct signature within five minutes and refuse anything else", () => {
    const body = event(), now = 1_794_200_000;
    expect(verifyPaddleSignature(body, sign(body, now), secret, now)).toBe(true);
    expect(verifyPaddleSignature(body, sign(body, now - 200), secret, now)).toBe(true);
    expect(verifyPaddleSignature(body, sign(body, now - 400), secret, now)).toBe(false); // replayed later
    expect(verifyPaddleSignature(body + " ", sign(body, now), secret, now)).toBe(false); // body changed
    expect(verifyPaddleSignature(body, sign(body, now, "another secret"), secret, now)).toBe(false);
    expect(verifyPaddleSignature(body, null, secret, now)).toBe(false);
    expect(verifyPaddleSignature(body, "ts=abc;h1=zz", secret, now)).toBe(false);
    expect(verifyPaddleSignature(body, sign(body, now), "", now)).toBe(false);
  });

  it("map subscription events to plans and statuses", () => {
    const prices = { pro: "pri_pro", studio: "pri_studio" };
    const ev = parsePaddleEvent(JSON.parse(event()), prices)!;
    expect(ev).toMatchObject({ eventId: "evt_01", plan: "pro", status: "active", subscriptionId: "sub_01", cancelAtPeriodEnd: false, userId: "8f7c1a52-3b1e-4c1a-9d2e-1f0a5b6c7d8e" });
    expect(ev.currentPeriodEnd?.toISOString()).toBe("2026-12-09T00:00:00.000Z");
    expect(parsePaddleEvent(JSON.parse(event({ items: [{ price: { id: "pri_studio" } }], scheduled_change: { action: "cancel" } })), prices)).toMatchObject({ plan: "studio", cancelAtPeriodEnd: true });
    expect(parsePaddleEvent(JSON.parse(event({ custom_data: { userId: "not-a-uuid" } })), prices)!.userId).toBeNull();
    expect(parsePaddleEvent({ event_id: "e", event_type: "transaction.completed", data: {} }, prices)).toBeNull();
  });

  it("keeps the plan catalogue consistent", () => {
    expect(PLANS.free.price).toBeNull();
    expect(PLANS.pro.earlyPrice).toBeLessThan(PLANS.pro.price!);
    expect(PLANS.free.limits.projects).toBeLessThan(PLANS.pro.limits.projects);
  });
});
