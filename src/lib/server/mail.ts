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

/**
 * Whether a message can reach anyone at all: sent by Resend, or kept in an outbox folder someone can
 * read (local use, tests). False on a serverless host with no email service, where a link would be lost.
 */
export const mailReachable = () => mailDelivers() || !(process.env.VERCEL && !process.env.MAIL_OUTBOX_DIR);

/** Keep the message in a folder; false when there is nowhere to keep it (nothing was sent or kept). */
async function toOutbox(m: Mail): Promise<boolean> {
  // serverless hosts have no writable project folder: nothing can be kept, so say so in the logs instead of failing the request
  if (!mailReachable()) {
    log.warn("mail.not_delivered", { reason: "no email service is connected (MAIL_DRIVER is not resend)", subject: m.subject });
    return false;
  }
  const dir = path.resolve(/* turbopackIgnore: true */ process.env.MAIL_OUTBOX_DIR || "./.data/outbox");
  await mkdir(dir, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}_${randomBytes(3).toString("hex")}.json`;
  await writeFile(path.join(dir, name), JSON.stringify({ ...m, from: process.env.MAIL_FROM || `${SITE.name} <no-reply@localhost>`, savedAt: new Date().toISOString() }, null, 2), "utf8");
  return true;
}

/** Where answers to our mail go: MAIL_REPLY_TO, else the public contact address once it is set. */
export function replyTo(): string | null {
  const r = process.env.MAIL_REPLY_TO?.trim() || process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  return r && /^[^\s@<>]+@[^\s@<>]+$/.test(r) ? r : null;
}

async function viaResend(m: Mail) {
  const key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) throw new Error("MAIL_DRIVER=resend needs RESEND_API_KEY and MAIL_FROM.");
  const res = await fetch(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [m.to], subject: m.subject, text: m.text, html: m.html, ...(replyTo() ? { reply_to: replyTo() } : {}) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/** Send one message. Throws when the provider refuses; callers decide whether that blocks the request. */
export async function sendMail(m: Mail): Promise<void> {
  const driver = mailDriver();
  if (driver === "resend") await viaResend(m);
  else if (!(await toOutbox(m))) return;
  log.info("mail.sent", { driver, to: m.to, subject: m.subject });
}

// --- messages -------------------------------------------------------------------------------------
// Transactional mail only: one action, one button, the plain-text twin always included. Table layout and
// inline styles, because that is what mail clients render; the mark is a PNG (most clients drop SVG).

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const C = { ink: "#1a1c1e", paper: "#f5f4ef", card: "#fcfbf8", line: "#e2dfd7", muted: "#6b7078", green: "#3d6b4f" };

export interface Layout { preheader: string; title: string; lines: string[]; button?: { label: string; url: string }; note?: string }

export function layout({ preheader, title, lines, button, note }: Layout) {
  const site = SITE.url.replace(/\/$/, "");
  const host = site.replace(/^https?:\/\//, "");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:${C.ink}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:0 4px 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle"><img src="${site}/email/topoluma-mark.png" width="28" height="28" alt="" style="display:block;border:0;border-radius:7px"></td>
<td style="vertical-align:middle;padding-left:10px;font-weight:700;font-size:13px;letter-spacing:0.22em;color:${C.ink}">${esc(SITE.name)}</td>
</tr></table></td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:12px;padding:32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="font-size:20px;font-weight:600;line-height:1.3;padding-bottom:14px">${esc(title)}</td></tr>
${lines.map((l) => `<tr><td style="font-size:15px;line-height:1.6;padding-bottom:12px">${esc(l)}</td></tr>`).join("")}
${button ? `<tr><td style="padding:10px 0 22px"><a href="${esc(button.url)}" style="display:inline-block;background:${C.ink};color:${C.paper};text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:7px">${esc(button.label)}</a></td></tr>
<tr><td style="font-size:12px;color:${C.muted};line-height:1.5;word-break:break-all">If the button does not work, copy this address into your browser:<br><a href="${esc(button.url)}" style="color:${C.green}">${esc(button.url)}</a></td></tr>` : ""}
${note ? `<tr><td style="font-size:13px;color:${C.muted};padding-top:20px;line-height:1.55;border-top:1px solid ${C.line};margin-top:12px">${esc(note)}</td></tr>` : ""}
</table></td></tr>
<tr><td style="padding:18px 4px 0;font-size:12px;line-height:1.6;color:${C.muted}">
${esc(SITE.name)} · Terrain intelligence for architecture · <a href="${site}" style="color:${C.muted}">${esc(host)}</a><br>
You received this message because of an action on your ${esc(SITE.name)} account. <a href="${site}/help" style="color:${C.muted}">Help</a> · <a href="${site}/privacy" style="color:${C.muted}">Privacy</a>
</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    title, "", ...lines,
    ...(button ? ["", `${button.label}:`, button.url] : []),
    ...(note ? ["", note] : []),
    "", "—", `${SITE.name} · ${host}`, `You received this message because of an action on your ${SITE.name} account.`,
  ].join("\n");
  return { html, text };
}

const mask = (email: string) => email.replace(/^(.).*(@.*)$/, "$1***$2");

export function resetMail(to: string, name: string, url: string): Mail {
  const { html, text } = layout({
    preheader: "Choose a new password. The link works once and expires in 30 minutes.",
    title: "Reset your password",
    lines: [`Hello ${name},`, "Someone asked to reset the password of your account. If it was you, choose a new password with the button below. The link works once and expires in 30 minutes. Afterwards every other device is signed out."],
    button: { label: "Choose a new password", url },
    note: "If you did not ask for this, you can ignore this email: your password stays the same.",
  });
  return { to, subject: `Reset your ${SITE.name} password`, html, text };
}

export function verifyMail(to: string, name: string, url: string): Mail {
  const { html, text } = layout({
    preheader: "One click to confirm your address. The link expires in 48 hours.",
    title: "Confirm your email address",
    lines: [`Hello ${name},`, "Please confirm that this is your email address, so you can reset your password if you ever need to. The link expires in 48 hours."],
    button: { label: "Confirm my email", url },
    note: `If you did not create a ${SITE.name} account, you can ignore this email.`,
  });
  return { to, subject: `Confirm your email for ${SITE.name}`, html, text };
}

/** To the new address: the account moves only after this link is opened. */
export function emailChangeConfirmMail(to: string, name: string, url: string): Mail {
  const { html, text } = layout({
    preheader: `Confirm this address to move your ${SITE.name} account to it.`,
    title: "Confirm your new email address",
    lines: [`Hello ${name},`, `You asked to use this address for your ${SITE.name} account. Your account keeps its current address until you confirm. The link works once and expires in 24 hours.`],
    button: { label: "Use this address", url },
    note: `If you did not ask for this, ignore this email: nothing changes.`,
  });
  return { to, subject: `Confirm your new email for ${SITE.name}`, html, text };
}

/** To the current address when a change is requested: nothing has happened yet. */
export function emailChangeRequestedMail(to: string, name: string, newEmail: string): Mail {
  const { html, text } = layout({
    preheader: "A change of email address was requested. Nothing changes until it is confirmed.",
    title: "An email change was requested",
    lines: [`Hello ${name},`, `Someone signed in to your ${SITE.name} account asked to move it to ${mask(newEmail)}. The account keeps this address until the new one is confirmed through the link sent to it.`],
    button: { label: "Review my account", url: `${SITE.url.replace(/\/$/, "")}/account` },
    note: "If this was not you, change your password at once and cancel the request on your account page; changing the password also signs out every other device.",
  });
  return { to, subject: `Email change requested for your ${SITE.name} account`, html, text };
}

/** To the old address after the change was confirmed. */
export function emailChangedMail(to: string, name: string, newEmail: string): Mail {
  const { html, text } = layout({
    preheader: `Your account now uses ${mask(newEmail)}.`,
    title: "Your email address was changed",
    lines: [`Hello ${name},`, `The email address of your ${SITE.name} account was changed to ${mask(newEmail)}, and other devices were signed out.`, "If you made this change, there is nothing to do."],
    note: replyTo()
      ? "If you did not, reply to this message straight away so we can help you recover the account."
      : `If you did not, contact us straight away through ${SITE.url.replace(/\/$/, "")}/contact so we can help you recover the account.`,
  });
  return { to, subject: `Your ${SITE.name} email address was changed`, html, text };
}

export function passwordChangedMail(to: string, name: string): Mail {
  const { html, text } = layout({
    preheader: "Your password was changed and other devices were signed out.",
    title: "Your password was changed",
    lines: [`Hello ${name},`, `The password of your ${SITE.name} account was just changed, and other devices were signed out.`, "If you made this change, there is nothing to do."],
    button: { label: "Reset my password", url: `${SITE.url.replace(/\/$/, "")}/forgot-password` },
    note: "If you did not do this, reset your password at once with the button above.",
  });
  return { to, subject: `Your ${SITE.name} password was changed`, html, text };
}
