import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { SITE } from "../site";
import { log } from "./log";

/**
 * Outgoing email behind one small interface.
 *
 * - `MAIL_DRIVER=outbox` (the default) writes each message as a JSON file to `MAIL_OUTBOX_DIR`
 *   (default `./.data/outbox`). Nothing is sent; this is for local use and tests. Links are never
 *   written to the logs.
 * - `MAIL_DRIVER=resend` sends through the Resend HTTP API with `RESEND_API_KEY` from `MAIL_FROM`.
 *
 * Another provider can be added by implementing `send` below.
 */

export interface Mail { to: string; subject: string; text: string; html: string }

export type MailDriver = "outbox" | "resend";

export function mailDriver(): MailDriver {
  return process.env.MAIL_DRIVER === "resend" ? "resend" : "outbox";
}

/** Whether messages actually leave the server (for the UI: "check your inbox" vs a local note). */
export const mailDelivers = () => mailDriver() === "resend";

async function toOutbox(m: Mail) {
  const dir = path.resolve(/* turbopackIgnore: true */ process.env.MAIL_OUTBOX_DIR || "./.data/outbox");
  await mkdir(dir, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}_${randomBytes(3).toString("hex")}.json`;
  await writeFile(path.join(dir, name), JSON.stringify({ ...m, from: process.env.MAIL_FROM || `${SITE.name} <no-reply@localhost>`, savedAt: new Date().toISOString() }, null, 2), "utf8");
}

async function viaResend(m: Mail) {
  const key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) throw new Error("MAIL_DRIVER=resend needs RESEND_API_KEY and MAIL_FROM.");
  const res = await fetch(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [m.to], subject: m.subject, text: m.text, html: m.html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/** Send one message. Throws when the provider refuses; callers decide whether that blocks the request. */
export async function sendMail(m: Mail): Promise<void> {
  const driver = mailDriver();
  if (driver === "resend") await viaResend(m);
  else await toOutbox(m);
  log.info("mail.sent", { driver, to: m.to, subject: m.subject });
}

// --- messages -------------------------------------------------------------------------------------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(title: string, lines: string[], button?: { label: string; url: string }, footer?: string) {
  const html = `<!doctype html><html><body style="margin:0;background:#f5f4ef;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1d1f23">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fcfbf8;border-radius:12px;border:1px solid #e2dfd7;padding:32px">
<tr><td style="font-weight:700;font-size:13px;letter-spacing:0.18em;color:#1a1c1e;padding-bottom:20px">${esc(SITE.name)}</td></tr>
<tr><td style="font-size:20px;font-weight:600;padding-bottom:12px">${esc(title)}</td></tr>
${lines.map((l) => `<tr><td style="font-size:15px;line-height:1.55;padding-bottom:12px">${esc(l)}</td></tr>`).join("")}
${button ? `<tr><td style="padding:8px 0 20px"><a href="${esc(button.url)}" style="display:inline-block;background:#1a1c1e;color:#f5f4ef;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:7px">${esc(button.label)}</a></td></tr>
<tr><td style="font-size:12px;color:#6b7078;line-height:1.5;word-break:break-all">If the button does not work, copy this address into your browser:<br>${esc(button.url)}</td></tr>` : ""}
${footer ? `<tr><td style="font-size:12px;color:#6b7078;padding-top:20px;line-height:1.5">${esc(footer)}</td></tr>` : ""}
</table></td></tr></table></body></html>`;
  const text = [title, "", ...lines, ...(button ? ["", `${button.label}: ${button.url}`] : []), ...(footer ? ["", footer] : [])].join("\n");
  return { html, text };
}

export function resetMail(to: string, name: string, url: string): Mail {
  const { html, text } = layout(
    "Reset your password",
    [`Hello ${name},`, "Someone asked to reset the password of your account. If it was you, choose a new password with the button below. The link works once and expires in 30 minutes."],
    { label: "Choose a new password", url },
    "If you did not ask for this, you can ignore this email; your password stays the same.",
  );
  return { to, subject: `Reset your ${SITE.name} password`, html, text };
}

export function verifyMail(to: string, name: string, url: string): Mail {
  const { html, text } = layout(
    "Confirm your email address",
    [`Hello ${name},`, `Please confirm that this is your email address, so you can reset your password if you ever need to. The link expires in 48 hours.`],
    { label: "Confirm my email", url },
    `If you did not create a ${SITE.name} account, you can ignore this email.`,
  );
  return { to, subject: `Confirm your email for ${SITE.name}`, html, text };
}

export function emailChangedMail(to: string, name: string, newEmail: string): Mail {
  const masked = newEmail.replace(/^(.).*(@.*)$/, "$1***$2");
  const { html, text } = layout(
    "Your email address was changed",
    [`Hello ${name},`, `The email address of your ${SITE.name} account was changed to ${masked}.`, "If you made this change, there is nothing to do. If you did not, reply to this message or contact us at once."],
  );
  return { to, subject: `Your ${SITE.name} email address was changed`, html, text };
}

export function passwordChangedMail(to: string, name: string): Mail {
  const { html, text } = layout(
    "Your password was changed",
    [`Hello ${name},`, `The password of your ${SITE.name} account was just changed, and other devices were signed out.`, "If you did not do this, reset your password at once from the sign-in page."],
  );
  return { to, subject: `Your ${SITE.name} password was changed`, html, text };
}
