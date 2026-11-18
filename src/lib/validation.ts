import { z } from "zod";
import { SIGNUP_SOURCE_OTHER_MAX, SIGNUP_SOURCE_VALUES } from "./attribution";

export const emailSchema = z.string().trim().toLowerCase().min(1, "Enter your email address").max(254, "That email is too long").pipe(z.email("Enter a valid email address"));
export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(200, "Use at most 200 characters")
  .refine((p) => p.trim().length >= 8, "Use at least 8 non-space characters");
export const nameSchema = z.string().trim().min(1, "Enter your name").max(80, "Use at most 80 characters");

/**
 * The optional "How did you first hear about TOPOLUMA?" answer. It must never block a sign-up, so
 * anything that is not a listed value (or an over-long "Other" text) is dropped to null, not refused.
 */
export const signupSourceSchema = z.enum(SIGNUP_SOURCE_VALUES).nullish().catch(null);
export const signupSourceOtherSchema = z.string().trim().max(SIGNUP_SOURCE_OTHER_MAX).nullish().catch(null);

export const signupSchema = z.object({ name: nameSchema, email: emailSchema, password: passwordSchema, source: signupSourceSchema, sourceOther: signupSourceOtherSchema });

/** The values stored with a new account: the answer, and the "Other" text only when the answer is Other. */
export function signupAttribution(v: { source?: string | null; sourceOther?: string | null }) {
  const source = v.source ?? null;
  const other = source === "other" && v.sourceOther ? v.sourceOther : null;
  return { signupSource: source, signupSourceOther: other };
}
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password").max(200) });
/** The current password is required (by the server) only when the email address changes. */
export const profileSchema = z.object({ name: nameSchema, email: emailSchema, currentPassword: z.string().max(200).optional() });
export const forgotSchema = z.object({ email: emailSchema });
export const tokenSchema = z.string().trim().min(20, "This link is not complete").max(100, "This link is not valid");
export const resetSchema = z.object({ token: tokenSchema, password: passwordSchema });
export const verifySchema = z.object({ token: tokenSchema });
export const passwordChangeSchema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password").max(200), newPassword: passwordSchema })
  .refine((v) => v.currentPassword !== v.newPassword, { message: "Choose a password different from the current one", path: ["newPassword"] });
export const deleteAccountSchema = z.object({ password: z.string().min(1, "Enter your password to confirm").max(200) });

/** Only allow redirects back into this site. */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
