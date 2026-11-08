import type { Metadata } from "next";
import { AccountForms } from "@/components/account/account-forms";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

export default async function AccountPage() {
  const user = await requireUser("/account");
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Account settings</h1>
      <p className="mt-1 text-muted">Member since {new Date(user.createdAt).toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" })}.</p>
      <AccountForms user={user} />
    </div>
  );
}
