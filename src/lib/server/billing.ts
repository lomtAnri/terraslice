import "server-only";
import { eq } from "drizzle-orm";
import { ACTIVE_STATUSES, PLANS, type PlanId, type PlanInfo } from "../billing/plans";
import { db, schema } from "../db";

/** Billing is switched on only when the owner sets BILLING_ENABLED=1 after configuring a provider. */
export const billingEnabled = () => process.env.BILLING_ENABLED === "1";

export interface Entitlement { enabled: boolean; plan: PlanId; info: PlanInfo; status: string | null; renewsAt: string | null; cancelAtPeriodEnd: boolean }

/** The plan that applies to a user right now. With billing off, everyone has everything (shown as "beta"). */
export async function entitlement(userId: string): Promise<Entitlement> {
  if (!billingEnabled()) return { enabled: false, plan: "studio", info: PLANS.studio, status: null, renewsAt: null, cancelAtPeriodEnd: false };
  const [s] = await db().select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, userId)).limit(1);
  const paid = s && ACTIVE_STATUSES.has(s.status) && (s.plan === "pro" || s.plan === "studio") ? (s.plan as PlanId) : "free";
  return { enabled: true, plan: paid, info: PLANS[paid], status: s?.status ?? null, renewsAt: s?.currentPeriodEnd?.toISOString() ?? null, cancelAtPeriodEnd: s?.cancelAtPeriodEnd ?? false };
}

/** How many projects the user may keep: the plan's limit when billing is on, the general cap otherwise. */
export async function projectLimit(userId: string, generalCap: number): Promise<{ max: number; plan: PlanId; billing: boolean }> {
  const e = await entitlement(userId);
  return { max: e.enabled ? Math.min(generalCap, e.info.limits.projects) : generalCap, plan: e.plan, billing: e.enabled };
}

export function limitMessage(l: { max: number; plan: PlanId; billing: boolean }) {
  return l.billing && l.plan === "free"
    ? `The free plan keeps up to ${l.max} projects. Delete one, or upgrade on the Billing page.`
    : `You can keep up to ${l.max} projects. Delete some to save new ones.`;
}
