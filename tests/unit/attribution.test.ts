import { describe, expect, it } from "vitest";
import { SIGNUP_SOURCES, signupSourceLabel } from "@/lib/attribution";
import { signupAttribution, signupSchema } from "@/lib/validation";

const base = { name: "Nino", email: "nino@example.com", password: "correct horse 1" };

describe("optional sign-up attribution", () => {
  it("offers the eleven answers from the brief, in order, with no default", () => {
    expect(SIGNUP_SOURCES.map((s) => s.label)).toEqual([
      "Google Search", "YouTube", "TikTok", "LinkedIn", "Reddit", "Facebook", "Architecture forum or community",
      "University or professor", "Friend or colleague", "Other", "I don't remember",
    ]);
    expect(signupSourceLabel("university")).toBe("University or professor");
    expect(signupSourceLabel(null)).toBeNull();
  });

  it("is optional: a sign-up without an answer is valid and stores nulls", () => {
    const r = signupSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(signupAttribution(r.data!)).toEqual({ signupSource: null, signupSourceOther: null });
  });

  it("keeps the free text only for 'Other', trimmed", () => {
    const other = signupSchema.parse({ ...base, source: "other", sourceOther: "  a podcast  " });
    expect(signupAttribution(other)).toEqual({ signupSource: "other", signupSourceOther: "a podcast" });
    const listed = signupSchema.parse({ ...base, source: "youtube", sourceOther: "ignored" });
    expect(signupAttribution(listed)).toEqual({ signupSource: "youtube", signupSourceOther: null });
    const blank = signupSchema.parse({ ...base, source: "other", sourceOther: "   " });
    expect(signupAttribution(blank)).toEqual({ signupSource: "other", signupSourceOther: null });
  });

  it("never blocks a sign-up: unknown values and over-long text are dropped, not refused", () => {
    for (const bad of [{ source: "<script>" }, { source: 42 }, { source: "other", sourceOther: "x".repeat(81) }, { sourceOther: { a: 1 } }]) {
      const r = signupSchema.safeParse({ ...base, ...bad });
      expect(r.success, JSON.stringify(bad)).toBe(true);
    }
    expect(signupAttribution(signupSchema.parse({ ...base, source: "nope" }))).toEqual({ signupSource: null, signupSourceOther: null });
    expect(signupAttribution(signupSchema.parse({ ...base, source: "other", sourceOther: "x".repeat(81) }))).toEqual({ signupSource: "other", signupSourceOther: null });
  });

  it("still refuses what was refused before (name, email, password)", () => {
    expect(signupSchema.safeParse({ ...base, email: "nope", source: "reddit" }).success).toBe(false);
  });
});
