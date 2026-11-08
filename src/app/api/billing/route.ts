import { requireApiUser } from "@/lib/server/auth";
import { entitlement } from "@/lib/server/billing";
import { json, route } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** The signed-in user's plan. */
export const GET = route(async () => {
  const { user } = await requireApiUser();
  const e = await entitlement(user.id);
  return json({ enabled: e.enabled, plan: e.plan, status: e.status, renewsAt: e.renewsAt, cancelAtPeriodEnd: e.cancelAtPeriodEnd }, { headers: { "Cache-Control": "no-store" } });
});
