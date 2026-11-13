import { MailWarning } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProjectsBrowser } from "@/components/dashboard/projects-browser";
import { RecentExports } from "@/components/dashboard/recent-exports";
import { SavedFiles } from "@/components/dashboard/saved-files";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Projects", robots: { index: false } };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const user = await requireUser("/dashboard");
  const { reset } = await searchParams;
  return (
    <div className="space-y-12">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Hello, {user.name.split(" ")[0]}</h1>
        <p className="mt-1 text-muted">Your saved sites. Open one to preview, cut sections or export again.</p>
        {reset && <p role="status" className="mt-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success">Your new password is saved. Other devices were signed out.</p>}
        {!user.emailVerified && (
          <p className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-muted" data-testid="verify-banner">
            <MailWarning className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <span>Please confirm your email address with the link we sent to {user.email}. <Link href="/account" className="font-medium text-accent hover:underline">Send it again</Link></span>
          </p>
        )}
      </div>
      <ProjectsBrowser />
      <SavedFiles />
      <RecentExports />
    </div>
  );
}
