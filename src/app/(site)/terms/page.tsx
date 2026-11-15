import type { Metadata } from "next";
import { LegalValue } from "@/components/site/legal-value";
import { Prose } from "@/components/site/prose";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Terms of use", description: "The terms for using TOPOLUMA: who provides it, accuracy limits, your exports and their licences, fair use, accounts, paid plans and liability.", path: "/terms" });

export default function TermsPage() {
  return (
    <Prose title="Terms of use" intro="Plain-language terms for using TOPOLUMA." updated="9 November 2026">
      <p className="rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm">These terms are a draft. They must be reviewed by a lawyer for the country of the operating company before paid plans open; the highlighted details are filled in by the owner.</p>
      <h2>Who provides the service</h2>
      <p>TOPOLUMA is provided by <LegalValue value={LEGAL.company} />, <LegalValue value={LEGAL.address} />, <LegalValue value={LEGAL.country} /> (registration <LegalValue value={LEGAL.registration} />). Contact: <LegalValue value={LEGAL.email} />.</p>
      <h2>The service</h2>
      <p>TOPOLUMA generates drawings and models from open geographic data. It is provided free of charge during the beta, as is, without any warranty that it will be available, error-free or fit for a particular purpose.</p>
      <h2>Not a survey</h2>
      <p>Exports are derived from global and crowd-sourced datasets. They are meant for context, study and early design. They are not a land survey and must not be used as the basis for construction, legal boundaries or engineering calculations without verification by a qualified surveyor.</p>
      <h2>Your exports</h2>
      <p>You may use exports for any purpose, including commercial work, as long as you respect the licences of the underlying data — in particular, credit “© OpenStreetMap contributors” when you publish drawings that contain OpenStreetMap data. See <a href="/data-sources#licences">licences</a>.</p>
      <h2>Fair use</h2>
      <p>Please don’t automate requests, scrape the service or try to get around limits. Map-layer requests are sent to community-run OpenStreetMap servers, and we limit use to keep them available for everyone.</p>
      <h2>Your account</h2>
      <p>Keep your password safe. You can delete your account at any time. We may suspend accounts that abuse the service.</p>
      <h2>Paid plans</h2>
      <p>Paid plans are not on sale yet; while billing is off, every account has every feature. When paid plans open, prices, what each plan includes, renewal, cancellation and refunds will be as shown on the <a href="/pricing">pricing page</a> and in <a href="/refunds">Refunds and cancellation</a> at the time of purchase. Payments will be processed by a payment provider acting as the seller of record.</p>
      <h2>Liability</h2>
      <p>To the extent the law allows, TOPOLUMA is not liable for indirect or consequential losses arising from use of the service or its exports.</p>
    </Prose>
  );
}
