import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { guideBySlug, GUIDES } from "@/lib/guides";
import { SOLUTIONS } from "@/lib/solutions";

describe("solution and guide content", () => {
  it("every guide a solution page links to exists", () => {
    for (const s of SOLUTIONS) for (const g of s.guides ?? []) expect(guideBySlug(g), `${s.slug} → ${g}`).toBeTruthy();
    for (const g of GUIDES) for (const r of g.related) expect(guideBySlug(r), `${g.slug} → ${r}`).toBeTruthy();
  });

  it("screenshots exist, are described and carry a caption", () => {
    for (const s of SOLUTIONS.filter((x) => x.image)) {
      const img = s.image!;
      expect(existsSync(join(process.cwd(), "public", img.src)), img.src).toBe(true);
      expect(img.alt.length, s.slug).toBeGreaterThan(40);
      expect(img.caption.length, s.slug).toBeGreaterThan(20);
    }
  });

  it("the main pages have an FAQ, and no answer is repeated across pages", () => {
    for (const slug of ["contour-line-generator", "3d-terrain-generator", "topographic-map-generator", "cad-terrain-export", "dxf-site-plan-export", "3d-terrain-model-export"]) {
      expect(SOLUTIONS.find((s) => s.slug === slug)?.faq?.length, slug).toBeGreaterThanOrEqual(4);
    }
    const answers = SOLUTIONS.flatMap((s) => (s.faq ?? []).map((f) => f.a));
    expect(new Set(answers).size).toBe(answers.length);
    const questions = SOLUTIONS.flatMap((s) => (s.faq ?? []).map((f) => f.q));
    expect(new Set(questions).size).toBe(questions.length);
  });

  it("guide slugs are unique and dated", () => {
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(GUIDES.length);
    for (const g of GUIDES) expect(g.updated >= g.published, g.slug).toBe(true);
  });
});
