# Accounts, sessions and email

## Architecture

- **Passwords**: scrypt (N=16384, r=8, p=1, 64-byte key, 16-byte salt), compared in constant time; a dummy
  hash is checked for unknown emails so timing does not reveal who is registered. Minimum 8 characters.
  New passwords are checked against the Have I Been Pwned range API (k-anonymity: only the first 5
  characters of the SHA-1 leave the server; fails open; `PWNED_PASSWORDS=off` disables it).
- **Sessions**: a random 32-byte token in an httpOnly, Secure, SameSite=Lax cookie (`ts_session`);
  only its SHA-256 is stored. 30-day lifetime, renewed when half used. The account page lists devices
  (browser and OS from the user agent, sign-in date), ends one, signs out all others, or everywhere.
- **Email links**: single use, only the SHA-256 stored, marked used in the same statement that checks
  them. Reset 30 min, verify 48 h, email change 24 h.
- **Email change**: needs the current password; the account keeps its address until the link sent to the
  new address is opened. The current address is told about the request and again after the change;
  other sessions end when it happens. A pending change can be cancelled.
- **Reset**: same answer for every address (no account discovery); using the link ends every session.
- **Rate limits** (stored in the database, so they hold across server instances; `Retry-After` sent):
  sign-in 8 failures per email and 30 per IP per 15 min; sign-up 10 per IP per hour; reset requests 3 per
  email and 10 per IP per hour; link use 20–30 per IP per hour; password checks 8 per user per 15 min;
  confirmation emails 3 per user per hour; email-change requests 5 per user per hour.
- **CSRF**: SameSite cookies plus an Origin check on every state-changing API request.

No database migration was needed: email-change links use the existing `auth_tokens` table (`kind` is text).

## Email delivery (Resend)

Code: `src/lib/server/mail.ts`. `MAIL_DRIVER=resend` sends through the Resend API; anything else writes
to an outbox folder (local and tests). On Vercel without Resend nothing can be written, so messages are
logged as not delivered and the UI says email is not connected.

Resend Free (checked 14 Nov 2026): 3,000 emails/month, 100/day, 3 domains, 30-day log retention.

Setup:
1. The owner creates a Resend account (free plan).
2. Resend → Domains → add `topoluma.com` (Resend suggests a sending subdomain).
3. Resend shows DKIM (TXT), SPF (TXT and MX on the sending subdomain) and optionally DMARC records.
   Add exactly those in Spaceship → Advanced DNS. They do not touch the A/CNAME records of the site.
4. When Resend shows the domain as verified, create an API key with *sending access* only.
5. Vercel → Environment variables (Production): `RESEND_API_KEY` (Secret, pasted by the owner),
   `MAIL_DRIVER=resend`, `MAIL_FROM=TOPOLUMA <no-reply@topoluma.com>`, optionally
   `MAIL_REPLY_TO=<a mailbox the owner reads>`. Redeploy.
6. Test: forgot-password for your own address; the email should arrive within a minute.

## Environment variables

| Name | Needed | Purpose |
|---|---|---|
| `MAIL_DRIVER` | for real email | `resend` |
| `RESEND_API_KEY` | with Resend | API key (secret) |
| `MAIL_FROM` | with Resend | e.g. `TOPOLUMA <no-reply@topoluma.com>`; the domain must be verified in Resend |
| `MAIL_REPLY_TO` | optional | where replies go; falls back to `NEXT_PUBLIC_CONTACT_EMAIL` |
| `PWNED_PASSWORDS` | optional | `off` disables the leaked-password check |
| `GOOGLE_SITE_VERIFICATION` | optional | Search Console meta tag (URL-prefix property only) |
