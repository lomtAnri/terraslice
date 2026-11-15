import { describe, expect, it } from "vitest";
import { OG_IMAGE, pageMetadata } from "@/lib/seo";

describe("pageMetadata", () => {
  it("gives a page its own share title, URL and image", () => {
    const m = pageMetadata({ title: "Pricing: free during the beta", description: "x".repeat(80), path: "/pricing" });
    expect(m.title).toBe("Pricing: free during the beta");
    expect(m.alternates?.canonical).toBe("/pricing");
    const og = m.openGraph as Record<string, unknown>;
    expect(og.title).toBe("Pricing: free during the beta · TOPOLUMA");
    expect(og.url).toBe("/pricing");
    expect(og.type).toBe("website");
    expect(og.images).toEqual([OG_IMAGE]);
    const tw = m.twitter as Record<string, unknown>;
    expect(tw.card).toBe("summary_large_image");
    expect(tw.title).toBe(og.title);
    expect(tw.images).toEqual([OG_IMAGE.url]);
  });

  it("keeps absolute titles as written and marks articles with their dates", () => {
    const m = pageMetadata({ title: "TopoExport alternative — TOPOLUMA vs TopoExport compared", description: "d", path: "/compare/topoluma-vs-topoexport", absoluteTitle: true, article: { published: "2026-11-14", modified: "2026-11-15" } });
    expect(m.title).toEqual({ absolute: "TopoExport alternative — TOPOLUMA vs TopoExport compared" });
    const og = m.openGraph as Record<string, unknown>;
    expect(og.title).toBe("TopoExport alternative — TOPOLUMA vs TopoExport compared");
    expect(og.type).toBe("article");
    expect(og.publishedTime).toBe("2026-11-14");
    expect(og.modifiedTime).toBe("2026-11-15");
  });
});
