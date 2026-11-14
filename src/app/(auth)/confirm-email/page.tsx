import type { Metadata } from "next";
import { ConfirmEmailChange } from "@/components/auth/recovery-forms";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Confirm your new email", robots: { index: false }, referrer: "no-referrer" };

export default async function ConfirmEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const user = await getCurrentUser();
  return <ConfirmEmailChange token={typeof token === "string" ? token : ""} signedIn={!!user} />;
}
