import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { guideBySlug, GUIDES } from "@/lib/guides";
import { CLUSTERS, solutionBySlug, SOLUTIONS } from "@/lib/solutions";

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

  it("every solution sits in a hub group, links only to pages that exist and has a title of its own", () => {
    const groups = new Set(CLUSTERS.map((c) => c.id));
    for (const s of SOLUTIONS) {
      expect(groups.has(s.cluster), s.slug).toBe(true);
      for (const r of s.related ?? []) expect(solutionBySlug(r), `${s.slug} → ${r}`).toBeTruthy();
      expect(s.related ?? [], s.slug).not.toContain(s.slug);
    }
    for (const c of CLUSTERS) expect(SOLUTIONS.some((s) => s.cluster === c.id), c.id).toBe(true);
    const titles = SOLUTIONS.map((s) => (s.seoTitle ?? s.title).toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(SOLUTIONS.map((s) => s.slug)).size).toBe(SOLUTIONS.length);
  });

  it("every solution page has use cases and at least four questions", () => {
    for (const s of SOLUTIONS) {
      expect(s.useCases?.length ?? 0, s.slug).toBeGreaterThanOrEqual(3);
      expect(s.faq?.length ?? 0, s.slug).toBeGreaterThanOrEqual(4);
    }
  });

  it("guide slugs are unique and dated", () => {
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(GUIDES.length);
    for (const g of GUIDES) expect(g.updated >= g.published, g.slug).toBe(true);
  });
});
