"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { PublicUser } from "@/lib/auth/types";
import { api, ApiError } from "@/lib/client/api";
import { deleteAccountSchema, passwordChangeSchema, profileSchema } from "@/lib/validation";

function issues(e: z.ZodError): Record<string, string> {
  const f: Record<string, string> = {};
  for (const i of e.issues) { const k = String(i.path[0] ?? "_"); if (!f[k]) f[k] = i.message; }
  return f;
}

function Card({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-6">
      <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-muted">{description}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

interface SessionRow { id: string; current: boolean; device: string; createdAt: string; expiresAt: string }

const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function AccountForms({ user, pendingEmail: initialPending = null, delivers = true }: { user: PublicUser; pendingEmail?: string | null; delivers?: boolean }) {
  const router = useRouter();
  const { toast } = useToast();

  const [profile, setProfile] = useState({ name: user.name, email: user.email, currentPassword: "" });
  const emailChanging = profile.email.trim().toLowerCase() !== user.email;
  const [pending, setPending] = useState<string | null>(initialPending);
  const [cBusy, setCBusy] = useState(false);
  const cancelChange = async () => {
    setCBusy(true);
    try {
      await api("/api/account/email-change", { method: "DELETE" });
      setPending(null);
      toast({ kind: "success", title: "Email change cancelled", body: `Your account keeps ${user.email}.` });
    } catch (err) {
      toast({ kind: "error", title: "Could not cancel", body: err instanceof Error ? err.message : undefined });
    } finally { setCBusy(false); }
  };

  const [pErr, setPErr] = useState<Record<string, string>>({});
  const [pBusy, setPBusy] = useState(false);
  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (pBusy) return;
    const r = profileSchema.safeParse({ name: profile.name, email: profile.email, ...(emailChanging ? { currentPassword: profile.currentPassword } : {}) });
    if (!r.success) return setPErr(issues(r.error));
    if (emailChanging && !profile.currentPassword) return setPErr({ currentPassword: "Enter your current password" });
    setPBusy(true);
    try {
      const res = await api<{ pendingEmail: string | null; delivers?: boolean }>("/api/account", { method: "PATCH", body: r.data });
      setProfile({ name: r.data.name, email: user.email, currentPassword: "" });
      setPErr({});
      if (res.pendingEmail) setPending(res.pendingEmail);
      toast(emailChanging
        ? { kind: "success", title: "Confirm the new address", body: res.delivers === false ? "No email service is connected on this server, so the link was not delivered." : `We sent a link to ${res.pendingEmail}. Your account keeps ${user.email} until you open it.` }
        : { kind: "success", title: "Profile saved" });
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setPErr(err.fields);
      else toast({ kind: "error", title: "Could not save", body: err instanceof Error ? err.message : undefined });
    } finally { setPBusy(false); }
  };

  const [vBusy, setVBusy] = useState(false);
  const resend = async () => {
    setVBusy(true);
    try {
      const r = await api<{ ok: true; already?: boolean; delivers?: boolean }>("/api/account/verify-email", { method: "POST" });
      toast(r.already ? { kind: "success", title: "Already confirmed" } : { kind: "success", title: "Link sent", body: r.delivers === false ? "No email service is connected on this server yet, so the link was not delivered." : `Check ${user.email}.` });
      if (r.already) router.refresh();
    } catch (err) {
      toast({ kind: "error", title: "Could not send the link", body: err instanceof Error ? err.message : undefined });
    } finally { setVBusy(false); }
  };

  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [wErr, setWErr] = useState<Record<string, string>>({});
  const [wBusy, setWBusy] = useState(false);
  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (wBusy) return;
    const r = passwordChangeSchema.safeParse(pw);
    if (!r.success) return setWErr(issues(r.error));
    setWBusy(true);
    try {
      await api("/api/account/password", { body: r.data });
      setPw({ currentPassword: "", newPassword: "" });
      setWErr({});
      toast({ kind: "success", title: "Password changed", body: "Other devices have been signed out." });
    } catch (err) {
      if (err instanceof ApiError && err.fields) setWErr(err.fields);
      else toast({ kind: "error", title: "Could not change password", body: err instanceof Error ? err.message : undefined });
    } finally { setWBusy(false); }
  };

  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [sBusy, setSBusy] = useState<string | null>(null);
  const loadSessions = () => api<{ sessions: SessionRow[] }>("/api/account/sessions").then((r) => setSessions(r.sessions)).catch(() => setSessions(null));
  useEffect(() => { void loadSessions(); }, []);
  const endSessions = async (what: "others" | "all" | string) => {
    setSBusy(what);
    try {
      if (what === "others") await api("/api/account/sessions", { method: "DELETE" });
      else if (what === "all") await api("/api/account/sessions?all=1", { method: "DELETE" });
      else {
        const r = await api<{ signedOut?: boolean }>(`/api/account/sessions/${what}`, { method: "DELETE" });
        if (r.signedOut) what = "all";
      }
      if (what === "all") { router.replace("/login"); router.refresh(); return; }
      toast({ kind: "success", title: what === "others" ? "Signed out of other devices" : "Device signed out" });
      await loadSessions();
    } catch (err) {
      toast({ kind: "error", title: "Could not sign out", body: err instanceof Error ? err.message : undefined });
    } finally { setSBusy(null); }
  };

  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState("");
  const [dErr, setDErr] = useState("");
  const [dBusy, setDBusy] = useState(false);
  const deleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (dBusy) return;
    const r = deleteAccountSchema.safeParse({ password: delPw });
    if (!r.success) return setDErr(r.error.issues[0].message);
    setDBusy(true);
    try {
      await api("/api/account", { method: "DELETE", body: r.data });
      router.replace("/");
      router.refresh();
    } catch (err) {
      setDErr(err instanceof Error ? err.message : "Could not delete the account.");
      setDBusy(false);
    }
  };

  return (
    <div className="mt-8 space-y-6">
      <Card title="Profile" description="The name and email address on your account.">
        <form onSubmit={saveProfile} noValidate className="space-y-4">
          <Field label="Name" error={pErr.name}>{(id, d) => <Input id={id} autoComplete="name" value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} aria-invalid={!!pErr.name} aria-describedby={d} />}</Field>
          <Field label="Email" error={pErr.email}>{(id, d) => <Input id={id} type="email" autoComplete="email" value={profile.email} onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))} aria-invalid={!!pErr.email} aria-describedby={d} />}</Field>
          {pending && !emailChanging && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm" data-testid="pending-email">
              <span>Waiting for confirmation of <strong>{pending}</strong>. Your account uses {user.email} until you open the link we sent there.</span>
              <Button variant="ghost" size="sm" onClick={cancelChange} loading={cBusy}>Cancel change</Button>
            </div>
          )}
          {emailChanging && (
            <Field label="Password to confirm the change" error={pErr.currentPassword} hint="Needed to move your account to another email address. We will send a link to the new address; nothing changes until you open it.">
              {(id, d) => <Input id={id} type="password" autoComplete="current-password" value={profile.currentPassword} onChange={(e) => setProfile((p) => ({ ...p, currentPassword: e.target.value }))} aria-invalid={!!pErr.currentPassword} aria-describedby={d} />}
            </Field>
          )}
          <div className="flex justify-end"><Button type="submit" loading={pBusy} disabled={profile.name === user.name && !emailChanging}>Save changes</Button></div>
        </form>
      </Card>

      <Card title="Email confirmation" description="A confirmed address lets you reset your password if you forget it.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" data-testid="email-status">
            {user.emailVerified ? <span className="text-success">{user.email} is confirmed.</span> : <span>{user.email} is <strong>not confirmed yet</strong>. {delivers ? "Open the link we emailed you." : "Email delivery is not connected on this server yet."}</span>}
          </p>
          {!user.emailVerified && delivers && <Button variant="outline" onClick={resend} loading={vBusy}>Send the link again</Button>}
        </div>
      </Card>

      <Card title="Password" description="Changing your password signs you out everywhere else.">
        <form onSubmit={changePassword} noValidate className="space-y-4">
          <Field label="Current password" error={wErr.currentPassword}>{(id, d) => <Input id={id} type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} aria-invalid={!!wErr.currentPassword} aria-describedby={d} />}</Field>
          <Field label="New password" error={wErr.newPassword} hint="At least 8 characters.">{(id, d) => <Input id={id} type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} aria-invalid={!!wErr.newPassword} aria-describedby={d} />}</Field>
          <div className="flex justify-end"><Button type="submit" loading={wBusy}>Change password</Button></div>
        </form>
      </Card>

      <Card title="Sessions" description="Devices where you are signed in. Sign out a device you do not recognise, then change your password.">
        {sessions === null ? <p className="text-sm text-muted">Checking…</p> : (
          <ul className="divide-y divide-border rounded-xl border border-border" data-testid="session-list">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{s.device}{s.current && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">This device</span>}</p>
                  <p className="text-xs text-muted">Signed in {when(s.createdAt)} · expires {when(s.expiresAt)}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => endSessions(s.id)} loading={sBusy === s.id} aria-label={`Sign out ${s.device}${s.current ? " (this device)" : ""}`}>Sign out</Button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => endSessions("others")} loading={sBusy === "others"} disabled={sessions !== null && sessions.length <= 1}>Sign out other devices</Button>
          <Button variant="outline" onClick={() => endSessions("all")} loading={sBusy === "all"}>Sign out everywhere</Button>
        </div>
      </Card>

      <section className="rounded-2xl border border-danger/30 bg-danger-soft/30 p-6">
        <h2 className="text-[15px] font-semibold tracking-tight text-danger">Delete account</h2>
        <p className="mt-1 text-sm text-muted">Removes your account, all projects and export history. This can’t be undone.</p>
        <Button variant="danger" className="mt-4" onClick={() => { setDelOpen(true); setDelPw(""); setDErr(""); }}>Delete my account</Button>
      </section>

      <Dialog open={delOpen} onClose={() => setDelOpen(false)} title="Delete your account?" description="Enter your password to confirm. All projects will be deleted.">
        <form onSubmit={deleteAccount} className="space-y-5">
          <Field label="Password" error={dErr}>{(id, d) => <Input id={id} type="password" autoComplete="current-password" value={delPw} onChange={(e) => { setDelPw(e.target.value); setDErr(""); }} aria-invalid={!!dErr} aria-describedby={d} autoFocus />}</Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDelOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={dBusy}>Delete account</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
