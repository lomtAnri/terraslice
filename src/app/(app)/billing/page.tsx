import type { Metadata } from "next";
import Link from "next/link";
import { PLANS } from "@/lib/billing/plans";
import { requireUser } from "@/lib/auth/session";
import { entitlement } from "@/lib/server/billing";

export const metadata: Metadata = { title: "Billing", robots: { index: false } };

export default async function BillingPage() {
  const user = await requireUser("/billing");
  const e = await entitlement(user.id);
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Billing</h1>
      {!e.enabled ? (
        <section className="mt-8 rounded-2xl border border-border bg-surface p-6 shadow-soft" data-testid="billing-beta">
          <h2 className="font-semibold">Beta: everything is included</h2>
          <p className="mt-2 text-sm text-muted">Paid plans are not on sale yet, so your account has every feature at no cost. When plans open you will be told by email first, and nothing will be charged unless you choose a plan.</p>
          <p className="mt-3 text-sm"><Link href="/pricing" className="font-medium text-accent hover:underline">See the planned plans</Link></p>
        </section>
      ) : (
        <section className="mt-8 rounded-2xl border border-border bg-surface p-6 shadow-soft">
          <h2 className="font-semibold">Your plan: {PLANS[e.plan].name}</h2>
          <p className="mt-2 text-sm text-muted">
            {e.status ? `Status: ${e.status}.` : "No paid subscription."}
            {e.renewsAt ? ` ${e.cancelAtPeriodEnd ? "Ends" : "Renews"} on ${new Date(e.renewsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.` : ""}
          </p>
          <p className="mt-3 text-sm text-muted">Checkout and the customer portal open from here once the payment provider is connected. See <Link href="/pricing" className="font-medium text-accent hover:underline">pricing</Link> and <Link href="/refunds" className="font-medium text-accent hover:underline">refunds and cancellation</Link>.</p>
        </section>
      )}
    </div>
  );
}
