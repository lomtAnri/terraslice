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
    <div className="mx-auto max-w-2xl">
      <p className="eyebrow">Settings</p>
      <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] sm:text-[28px]">Billing</h1>
      {!e.enabled ? (
        <section className="mt-8 rounded-2xl border border-border bg-surface p-6" data-testid="billing-beta">
          <span className="inline-flex h-5 items-center rounded-md bg-accent-soft px-1.5 text-[11px] font-medium text-accent">Beta</span>
          <h2 className="mt-3 text-[15px] font-semibold tracking-tight">Beta: everything is included</h2>
          <p className="mt-2 text-sm text-muted">Paid plans are not on sale yet, so your account has every feature at no cost. When plans open you will be told by email first, and nothing will be charged unless you choose a plan.</p>
          <p className="mt-3 text-sm"><Link href="/pricing" className="font-medium text-accent hover:underline">See the planned plans</Link></p>
        </section>
      ) : (
        <section className="mt-8 rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-[15px] font-semibold tracking-tight">Your plan: {PLANS[e.plan].name}</h2>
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
