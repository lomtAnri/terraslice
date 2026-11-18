"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { SIGNUP_SOURCE_OTHER_MAX, SIGNUP_SOURCES } from "@/lib/attribution";
import { api, ApiError } from "@/lib/client/api";
import { loginSchema, safeNext, signupSchema } from "@/lib/validation";

export function AuthForm({ mode, next }: { mode: "login" | "signup"; next?: string }) {
  const router = useRouter();
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  // optional, self-reported: how the person first heard about TOPOLUMA (sign-up only; no default)
  const [source, setSource] = useState("");
  const [sourceOther, setSourceOther] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const target = safeNext(next);

  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => { const c = { ...x }; delete c[k]; return c; });
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFormError("");
    const schema = mode === "signup" ? signupSchema : loginSchema;
    const answer = source ? { source, ...(source === "other" && sourceOther.trim() ? { sourceOther: sourceOther.trim() } : {}) } : {};
    const parsed = schema.safeParse(mode === "signup" ? { ...values, ...answer } : { email: values.email, password: values.password });
    if (!parsed.success) {
      const f: Record<string, string> = {};
      for (const i of parsed.error.issues) { const k = String(i.path[0]); if (!f[k]) f[k] = i.message; }
      setErrors(f);
      return;
    }
    setBusy(true);
    try {
      await api(`/api/auth/${mode}`, { body: parsed.data });
      router.replace(target);
      router.refresh();
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError) {
        if (err.fields && Object.keys(err.fields).length) setErrors(err.fields);
        else setFormError(err.message);
      } else setFormError("Something went wrong. Please try again.");
    }
  }

  const isSignup = mode === "signup";
  return (
    <div className="sm:rounded-2xl sm:border sm:border-border sm:bg-surface sm:p-8 sm:shadow-soft lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
      <h1 className="text-[26px] font-semibold tracking-[-0.025em]">{isSignup ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-1.5 text-sm text-muted">{isSignup ? "Save projects and keep your export history. Free while in beta." : "Sign in to open your saved sites."}</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        {isSignup && (
          <Field label="Name" error={errors.name}>
            {(id, d) => <Input id={id} name="name" autoComplete="name" value={values.name} onChange={set("name")} aria-invalid={!!errors.name} aria-describedby={d} placeholder="Nino Beridze" />}
          </Field>
        )}
        <Field label="Email" error={errors.email}>
          {(id, d) => <Input id={id} name="email" type="email" autoComplete="email" inputMode="email" value={values.email} onChange={set("email")} aria-invalid={!!errors.email} aria-describedby={d} placeholder="you@studio.com" />}
        </Field>
        <Field label="Password" error={errors.password} hint={isSignup ? "At least 8 characters." : undefined}>
          {(id, d) => (
            <div className="relative">
              <Input id={id} name="password" type={show ? "text" : "password"} autoComplete={isSignup ? "new-password" : "current-password"} value={values.password} onChange={set("password")} aria-invalid={!!errors.password} aria-describedby={d} className="pr-10" />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-subtle hover:text-fg" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          )}
        </Field>
        {isSignup && (
          <Field label="How did you first hear about TOPOLUMA?" optional>
            {(id) => (
              <Select id={id} name="source" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">Choose an answer</option>
                {SIGNUP_SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
            )}
          </Field>
        )}
        {isSignup && source === "other" && (
          <Field label="Where?" optional>
            {(id) => <Input id={id} name="sourceOther" value={sourceOther} maxLength={SIGNUP_SOURCE_OTHER_MAX} onChange={(e) => setSourceOther(e.target.value)} placeholder="A newsletter, a podcast, a talk…" />}
          </Field>
        )}
        {!isSignup && (
          <p className="-mt-1 text-right text-sm"><Link href="/forgot-password" className="font-medium text-accent hover:underline">Forgot your password?</Link></p>
        )}
        {formError && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{formError}</p>}
        <Button type="submit" className="w-full" size="lg" loading={busy}>{isSignup ? "Create account" : "Sign in"}</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {isSignup ? "Already have an account? " : "New to TOPOLUMA? "}
        <Link href={`${isSignup ? "/login" : "/signup"}${next ? `?next=${encodeURIComponent(target)}` : ""}`} className="font-medium text-accent hover:underline">
          {isSignup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
