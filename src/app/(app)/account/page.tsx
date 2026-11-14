import type { Metadata } from "next";
import { AccountForms } from "@/components/account/account-forms";
import { requireUser } from "@/lib/auth/session";
import { pendingEmailChange } from "@/lib/auth/tokens";
import { mailReachable } from "@/lib/server/mail";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

export default async function AccountPage() {
  const user = await requireUser("/account");
  const pendingEmail = await pendingEmailChange(user.id);
  return (
    <div className="mx-auto max-w-2xl">
      <p className="eyebrow">Settings</p>
      <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] sm:text-[28px]">Account settings</h1>
      <p className="mt-1 text-[13px] text-muted">Member since {new Date(user.createdAt).toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" })}.</p>
      <AccountForms user={user} pendingEmail={pendingEmail} delivers={mailReachable()} />
    </div>
  );
}
