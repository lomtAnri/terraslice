/**
 * Company details for the legal and contact pages. They come from environment variables set by the
 * owner before building; until then the pages show clearly marked placeholders.
 */
const v = (value: string | undefined, placeholder: string) => (value && value.trim() ? value.trim() : placeholder);

export const LEGAL = {
  company: v(process.env.NEXT_PUBLIC_LEGAL_NAME, "[COMPANY LEGAL NAME]"),
  address: v(process.env.NEXT_PUBLIC_LEGAL_ADDRESS, "[REGISTERED ADDRESS]"),
  country: v(process.env.NEXT_PUBLIC_LEGAL_COUNTRY, "[COUNTRY OF REGISTRATION]"),
  email: v(process.env.NEXT_PUBLIC_CONTACT_EMAIL, "[CONTACT EMAIL]"),
  registration: v(process.env.NEXT_PUBLIC_LEGAL_REGISTRATION, "[COMPANY REGISTRATION NUMBER]"),
};

/** True while any placeholder is still showing (used by the launch checklist and the health page). */
export const legalPlaceholders = () => Object.values(LEGAL).some((x) => x.startsWith("["));

export const isPlaceholder = (s: string) => s.startsWith("[") && s.endsWith("]");
