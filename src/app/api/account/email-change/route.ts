import { cancelEmailChange, pendingEmailChange } from "@/lib/auth/tokens";
import { requireApiUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** The address a change is waiting to be confirmed for, if any. */
export const GET = route(async () => {
  const { user } = await requireApiUser();
  return json({ pendingEmail: await pendingEmailChange(user.id) }, { headers: { "Cache-Control": "no-store" } });
});

/** Cancel a pending change: the link sent to the new address stops working. */
export const DELETE = route(async () => {
  const { user } = await requireApiUser();
  await cancelEmailChange(user.id);
  return json({ ok: true });
});
