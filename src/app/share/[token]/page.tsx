import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SharedViewer } from "@/components/share/shared-viewer";
import { openShare } from "@/lib/server/shares";

export const dynamic = "force-dynamic";

// a shared link is private to whoever has it: never indexed, and the page address is never sent on
export const metadata: Metadata = { title: "Shared massing study", robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" };

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const snap = await openShare(token).catch(() => null);
  if (!snap) notFound();
  return <SharedViewer snapshot={snap} />;
}
