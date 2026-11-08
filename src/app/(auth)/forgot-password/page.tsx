import type { Metadata } from "next";
import { ForgotForm } from "@/components/auth/recovery-forms";

export const metadata: Metadata = { title: "Reset your password", alternates: { canonical: "/forgot-password" }, robots: { index: false } };

export default function ForgotPasswordPage() {
  return <ForgotForm />;
}
