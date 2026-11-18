/**
 * Self-reported attribution: an optional answer to "How did you first hear about TOPOLUMA?",
 * asked once, on the sign-up form. It is stored with the account and read only in aggregate by
 * the owner (scripts/growth-report.ts). Nothing here tracks visitors.
 */
export const SIGNUP_SOURCES = [
  { value: "google_search", label: "Google Search" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "reddit", label: "Reddit" },
  { value: "facebook", label: "Facebook" },
  { value: "forum", label: "Architecture forum or community" },
  { value: "university", label: "University or professor" },
  { value: "friend", label: "Friend or colleague" },
  { value: "other", label: "Other" },
  { value: "dont_remember", label: "I don't remember" },
] as const;

export type SignupSource = (typeof SIGNUP_SOURCES)[number]["value"];

export const SIGNUP_SOURCE_VALUES = SIGNUP_SOURCES.map((s) => s.value) as [SignupSource, ...SignupSource[]];

/** Longest free-text answer kept for "Other". */
export const SIGNUP_SOURCE_OTHER_MAX = 80;

export const signupSourceLabel = (v: string | null | undefined) => SIGNUP_SOURCES.find((s) => s.value === v)?.label ?? null;
