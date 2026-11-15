import type { Metadata } from "next";
import { LegalValue } from "@/components/site/legal-value";
import { Prose } from "@/components/site/prose";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Refunds and cancellation", description: "How to cancel a TOPOLUMA subscription and when you can get a refund.", path: "/refunds" });

export default function RefundsPage() {
  return (
    <Prose title="Refunds and cancellation" intro="Paid plans are not on sale yet. This page states how cancellation and refunds will work when they are, so you know before you buy." updated="9 November 2026">
      <p className="rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm">Draft for the owner’s review. It must be checked against the payment provider’s terms and the law of <LegalValue value={LEGAL.country} /> before paid plans open.</p>
      <h2>Cancelling</h2>
      <ul>
        <li>You can cancel at any time from the Billing page of your account. No email or call is needed.</li>
        <li>After cancelling, the paid plan stays active until the end of the period you have paid for; it does not renew.</li>
        <li>When it ends, your account moves to the free plan. Your projects are kept; if you have more than the free plan allows, you can still open, export and delete them, but not create new ones.</li>
      </ul>
      <h2>Refunds</h2>
      <ul>
        <li>If you are not happy, ask for a refund within 14 days of your first payment for a plan and you get the full amount back.</li>
        <li>Renewals are not refunded once the new period has started, unless the service did not work for you and we could not fix it; then we refund the unused part.</li>
        <li>Payments are handled by our payment provider, which acts as the seller of record and issues the invoice; refunds go back to the original payment method.</li>
      </ul>
      <h2>Price changes</h2>
      <p>We tell you by email at least 30 days before a price change takes effect for your subscription. You can cancel before then.</p>
      <h2>Contact</h2>
      <p>Billing questions: <LegalValue value={LEGAL.email} />.</p>
    </Prose>
  );
}
