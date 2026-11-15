import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { PLANS, type PlanId } from "@/lib/billing/plans";
import { cn } from "@/lib/cn";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Pricing: free during the beta", description: "TOPOLUMA is free during the beta, with every feature included. These are the plans planned for launch: Free, Pro and Studio.", path: "/pricing" });

const ORDER: PlanId[] = ["free", "pro", "studio"];

export default function PricingPage() {
  const live = process.env.BILLING_ENABLED === "1";
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Pricing</h1>
        {live ? (
          <p className="mt-4 text-lg text-muted">Start free. Upgrade when you need more projects and every format.</p>
        ) : (
          <p className="mt-4 text-lg text-muted" data-testid="pricing-beta">Everything is free while TOPOLUMA is in beta. The plans below are planned for launch and are <strong className="text-fg">not on sale yet</strong>; nothing will be charged without your explicit agreement.</p>
        )}
      </header>
      <div className="mt-12 grid gap-5 lg:grid-cols-3">
        {ORDER.map((id) => {
          const p = PLANS[id];
          const featured = id === "pro";
          return (
            <section key={id} aria-labelledby={`plan-${id}`} className={cn("flex flex-col rounded-2xl border bg-surface p-6", featured ? "border-accent shadow-float" : "border-border")}>
              <h2 id={`plan-${id}`} className="text-lg font-semibold">{p.name}</h2>
              <p className="mt-1 text-sm text-muted">{p.blurb}</p>
              <p className="mt-5">
                {p.price == null ? <span className="text-3xl font-semibold">$0</span> : (
                  <>
                    <span className="text-3xl font-semibold">${(p.earlyPrice ?? p.price).toFixed(2)}</span>
                    <span className="text-sm text-muted"> / month</span>
                    {p.earlyPrice && <span className="mt-1 block text-xs text-muted">Early access price; ${p.price.toFixed(2)} later</span>}
                  </>
                )}
              </p>
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />{f}</li>)}
              </ul>
              <ButtonLink href={live && id !== "free" ? "/billing" : "/signup"} className="mt-6 w-full" variant={featured ? "primary" : "outline"}>
                {live ? (id === "free" ? "Start free" : `Choose ${p.name}`) : "Create a free account"}
              </ButtonLink>
            </section>
          );
        })}
      </div>
      <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-muted">
        Prices in US dollars; taxes may be added at checkout depending on your country. Cancel any time; see <Link href="/refunds" className="font-medium text-accent hover:underline">refunds and cancellation</Link>. Team workspaces in Studio are planned and not available yet.
      </p>
    </div>
  );
}
