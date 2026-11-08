import type { Metadata } from "next";
import { VerifyEmail } from "@/components/auth/recovery-forms";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false }, referrer: "no-referrer" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const user = await getCurrentUser();
  return <VerifyEmail token={typeof token === "string" ? token : ""} signedIn={!!user} />;
}
