"use client";

import { CheckCircle2, Eye, EyeOff, MailCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { api, ApiError } from "@/lib/client/api";
import { forgotSchema, passwordSchema } from "@/lib/validation";

function Card({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="sm:rounded-2xl sm:border sm:border-border sm:bg-surface sm:p-8 sm:shadow-soft lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {intro && <p className="mt-1.5 text-sm text-muted">{intro}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

function Notice({ kind, children }: { kind: "ok" | "error"; children: ReactNode }) {
  const Icon = kind === "ok" ? CheckCircle2 : TriangleAlert;
  return (
    <div role={kind === "error" ? "alert" : "status"} className={kind === "ok" ? "flex gap-2.5 rounded-lg bg-success-soft px-3 py-2.5 text-sm text-success" : "flex gap-2.5 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger"}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

/** Ask for a reset link. */
export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<null | { delivers: boolean }>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const r = forgotSchema.safeParse({ email });
    if (!r.success) return setError(r.error.issues[0].message);
    setBusy(true); setError("");
    try {
      const res = await api<{ ok: true; delivers: boolean }>("/api/auth/forgot", { body: r.data });
      setSent({ delivers: res.delivers });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  if (sent) {
    return (
      <Card title={sent.delivers ? "Check your email" : "Email is not connected yet"}>
        <div className="flex flex-col items-center gap-3 text-center">
          <MailCheck className="size-10 text-accent" aria-hidden />
          {sent.delivers ? (
            <p className="text-sm text-muted" data-testid="forgot-sent">
              If an account uses <strong className="text-fg">{email.trim().toLowerCase()}</strong>, a link to choose a new password is on its way. It works once and expires in 30 minutes.
            </p>
          ) : (
            <p className="text-sm text-muted" data-testid="mail-not-connected">This server is not connected to an email service yet, so no reset link could be sent. Please <Link href="/contact" className="font-medium text-accent hover:underline">contact us</Link> if you cannot sign in.</p>
          )}
          <Link href="/login" className="mt-2 text-sm font-medium text-accent hover:underline">Back to sign in</Link>
        </div>
      </Card>
    );
  }
  return (
    <Card title="Reset your password" intro="Enter the email address of your account and we will send you a link to choose a new password.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" error={error}>
          {(id, d) => <Input id={id} name="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} aria-invalid={!!error} aria-describedby={d} placeholder="you@studio.com" autoFocus />}
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={busy}>Send the link</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">Remembered it? <Link href="/login" className="font-medium text-accent hover:underline">Sign in</Link></p>
    </Card>
  );
}

/** Choose a new password with the token from the link. */
export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!token) {
    return (
      <Card title="This link is not complete">
        <Notice kind="error">Open the newest link from the email again, or ask for a new one.</Notice>
        <ButtonLink href="/forgot-password" className="mt-5 w-full" size="lg">Ask for a new link</ButtonLink>
      </Card>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const r = passwordSchema.safeParse(pw);
    if (!r.success) return setError(r.error.issues[0].message);
    setBusy(true); setError(""); setFormError("");
    try {
      await api("/api/auth/reset", { body: { token, password: r.data } });
      router.replace("/dashboard?reset=1");
      router.refresh();
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.fields?.password) setError(err.fields.password);
      else setFormError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  return (
    <Card title="Choose a new password" intro="After this, every other device is signed out and you are signed in here.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="New password" error={error} hint="At least 8 characters.">
          {(id, d) => (
            <div className="relative">
              <Input id={id} name="password" type={show ? "text" : "password"} autoComplete="new-password" value={pw} onChange={(e) => { setPw(e.target.value); setError(""); }} aria-invalid={!!error} aria-describedby={d} className="pr-10" autoFocus />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-subtle hover:text-fg" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          )}
        </Field>
        {formError && (
          <Notice kind="error">
            {formError} <Link href="/forgot-password" className="font-medium underline">Ask for a new link</Link>
          </Notice>
        )}
        <Button type="submit" className="w-full" size="lg" loading={busy}>Save the new password</Button>
      </form>
    </Card>
  );
}

/** Confirm an email address: posts the token once when the page opens (link scanners that do not run scripts cannot use it up). */
export function VerifyEmail({ token, signedIn }: { token: string; signedIn: boolean }) {
  const [state, setState] = useState<"working" | "ok" | "error">(token ? "working" : "error");
  const [message, setMessage] = useState(token ? "" : "This link is not complete. Open the newest link from the email again.");
  const once = useRef(false);
  useEffect(() => {
    if (!token || once.current) return;
    once.current = true;
    api("/api/auth/verify", { body: { token } })
      .then(() => setState("ok"))
      .catch((err) => { setState("error"); setMessage(err instanceof Error ? err.message : "This link could not be used."); });
  }, [token]);

  return (
    <Card title={state === "ok" ? "Email confirmed" : state === "working" ? "Confirming your email…" : "We could not confirm your email"}>
      {state === "working" && <div className="flex justify-center py-4"><Spinner /></div>}
      {state === "ok" && (
        <>
          <Notice kind="ok"><span data-testid="verify-ok">Thank you. Your email address is confirmed.</span></Notice>
          <ButtonLink href={signedIn ? "/dashboard" : "/login"} className="mt-5 w-full" size="lg">{signedIn ? "Go to your projects" : "Sign in"}</ButtonLink>
        </>
      )}
      {state === "error" && (
        <>
          <Notice kind="error">{message}</Notice>
          <ButtonLink href={signedIn ? "/account" : "/login"} variant="outline" className="mt-5 w-full" size="lg">{signedIn ? "Send a new link from your account" : "Sign in to send a new link"}</ButtonLink>
        </>
      )}
    </Card>
  );
}

/** Move the account to a new address: like VerifyEmail, the token is posted once by the page itself. */
export function ConfirmEmailChange({ token, signedIn }: { token: string; signedIn: boolean }) {
  const [state, setState] = useState<"working" | "ok" | "error">(token ? "working" : "error");
  const [message, setMessage] = useState(token ? "" : "This link is not complete. Open the newest link from the email again.");
  const [email, setEmail] = useState("");
  const [stillIn, setStillIn] = useState(signedIn);
  const once = useRef(false);
  useEffect(() => {
    if (!token || once.current) return;
    once.current = true;
    api<{ user: { email: string }; signedIn: boolean }>("/api/auth/confirm-email", { body: { token } })
      .then((r) => { setEmail(r.user.email); setStillIn(r.signedIn); setState("ok"); })
      .catch((err) => { setState("error"); setMessage(err instanceof Error ? err.message : "This link could not be used."); });
  }, [token]);

  return (
    <Card title={state === "ok" ? "Email address changed" : state === "working" ? "Changing your email…" : "We could not change your email"}>
      {state === "working" && <div className="flex justify-center py-4"><Spinner /></div>}
      {state === "ok" && (
        <>
          <Notice kind="ok"><span data-testid="confirm-email-ok">Your account now uses {email}. Other devices were signed out.</span></Notice>
          <ButtonLink href={stillIn ? "/account" : "/login"} className="mt-5 w-full" size="lg">{stillIn ? "Back to your account" : "Sign in with the new address"}</ButtonLink>
        </>
      )}
      {state === "error" && (
        <>
          <Notice kind="error">{message}</Notice>
          <ButtonLink href={signedIn ? "/account" : "/login"} variant="outline" className="mt-5 w-full" size="lg">{signedIn ? "Go to your account" : "Sign in"}</ButtonLink>
        </>
      )}
    </Card>
  );
}
