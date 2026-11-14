import { count, eq, sql } from "drizzle-orm";
import { MailWarning } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProjectsBrowser } from "@/components/dashboard/projects-browser";
import { RecentExports } from "@/components/dashboard/recent-exports";
import { RefreshOnChange } from "@/components/dashboard/refresh-on-change";
import { SavedFiles } from "@/components/dashboard/saved-files";
import { requireUser } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";
import { formatBytes } from "@/lib/saved-exports";
import { mailReachable } from "@/lib/server/mail";
import { savedExportsEnabled, usage } from "@/lib/server/saved-exports";

export const metadata: Metadata = { title: "Projects", robots: { index: false } };

async function overview(userId: string) {
  try {
    const [[p], [e], u] = await Promise.all([
      db().select({ n: count() }).from(schema.projects).where(eq(schema.projects.userId, userId)),
      db().select({ n: sql<number>`count(*)::int` }).from(schema.exportsLog).where(eq(schema.exportsLog.userId, userId)),
      usage(userId),
    ]);
    return { projects: Number(p.n), exports: Number(e.n), usage: u };
  } catch {
    return null;
  }
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const user = await requireUser("/dashboard");
  const { reset } = await searchParams;
  const o = await overview(user.id);
  const share = o ? Math.min(1, o.usage.used / o.usage.limit) : 0;
  return (
    <div className="space-y-12">
      <RefreshOnChange />
      <div>
        <p className="eyebrow">Workspace</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] sm:text-[28px]">Hello, {user.name.split(" ")[0]}</h1>
        <p className="mt-1 text-[13px] text-muted">Your saved sites. Open one to preview, cut sections or export again.</p>
        {reset && <p role="status" className="mt-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success">Your new password is saved. Other devices were signed out.</p>}
        {!user.emailVerified && (
          <p className="mt-4 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-soft px-3 py-2.5 text-sm text-fg" data-testid="verify-banner">
            <MailWarning className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            {mailReachable()
              ? <span>Please confirm your email address with the link we sent to {user.email}. <Link href="/account" className="font-medium underline underline-offset-2 hover:text-accent">Send it again</Link></span>
              : <span>Your email address {user.email} is not confirmed yet. Email delivery is not connected on this server, so confirmation links cannot be sent at the moment.</span>}
          </p>
        )}
        {o && (
          <dl className="mt-6 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3" data-testid="overview">
            <div className="bg-surface px-5 py-4">
              <dt className="eyebrow">Projects</dt>
              <dd className="mt-1.5 font-mono text-xl tabular-nums">{o.projects}</dd>
            </div>
            <div className="bg-surface px-5 py-4">
              <dt className="eyebrow">Saved files</dt>
              <dd className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono text-xl tabular-nums">{savedExportsEnabled() ? formatBytes(o.usage.used) : "—"}</span>
                {savedExportsEnabled() && <span className="text-xs text-muted">of {formatBytes(o.usage.limit)} · {o.usage.count} {o.usage.count === 1 ? "file" : "files"}</span>}
              </dd>
              {savedExportsEnabled() && <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden="true"><div className={share > 0.9 ? "h-full bg-danger" : "h-full bg-accent"} style={{ width: `${Math.max(share * 100, share > 0 ? 1 : 0)}%` }} /></div>}
            </div>
            <div className="bg-surface px-5 py-4">
              <dt className="eyebrow">Exports</dt>
              <dd className="mt-1.5 font-mono text-xl tabular-nums">{o.exports}</dd>
            </div>
          </dl>
        )}
      </div>
      <ProjectsBrowser />
      <SavedFiles />
      <RecentExports />
    </div>
  );
}
