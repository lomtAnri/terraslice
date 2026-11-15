import type { Metadata } from "next";
import { LegalValue } from "@/components/site/legal-value";
import { Prose } from "@/components/site/prose";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Contact", description: "How to reach the people behind TOPOLUMA: support, privacy requests and billing questions.", path: "/contact" });

export default function ContactPage() {
  return (
    <Prose title="Contact" intro="Questions, problems with an export, privacy requests or billing: write to us and a person will answer.">
      <h2>Email</h2>
      <p><LegalValue value={LEGAL.email} /></p>
      <p>Please include the project name and, for export problems, the format, paper size and scale you chose. We usually answer within two working days.</p>
      <h2>Privacy requests</h2>
      <p>You can change or delete your data yourself in <a href="/account">Account settings</a>. For a copy of your data or any other request about personal data, write to the address above from the email address of your account.</p>
      <h2>Who runs TOPOLUMA</h2>
      <p><LegalValue value={LEGAL.company} /><br /><LegalValue value={LEGAL.address} /><br /><LegalValue value={LEGAL.country} /><br />Registration: <LegalValue value={LEGAL.registration} /></p>
    </Prose>
  );
}
