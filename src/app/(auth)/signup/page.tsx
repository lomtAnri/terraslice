import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/validation";

export const metadata: Metadata = { title: "Create a free account", description: "Create a free TOPOLUMA account to save sites, keep imported files and exports, and come back to your projects from any device.", alternates: { canonical: "/signup" } };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(safeNext(next));
  return <AuthForm mode="signup" next={next} />;
}
