import type { MetadataRoute } from "next";
import { UPDATED } from "@/lib/compare/topoexport";
import { GUIDES } from "@/lib/guides";
import { SITE } from "@/lib/site";
import { SOLUTIONS } from "@/lib/solutions";

/**
 * Public, indexable pages only (sign-in, account and project pages are left out). `lastModified` is
 * given only where the page carries a real date, so search engines are not told that everything
 * changed on every build.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const at = (path: string) => `${SITE.url}${path || "/"}`;
  const pages: [string, number][] = [
    ["", 1], ["/studio", 0.9], ["/features", 0.8], ["/pricing", 0.7], ["/help", 0.7], ["/data-sources", 0.6],
    ["/solutions", 0.7],
    ...SOLUTIONS.map((s): [string, number] => [`/solutions/${s.slug}`, 0.6]),
    ["/guides", 0.6], ["/compare", 0.5],
    ["/signup", 0.4], ["/contact", 0.4], ["/privacy", 0.2], ["/terms", 0.2], ["/refunds", 0.2], ["/cookies", 0.2],
  ];
  return [
    ...pages.map(([path, priority]) => ({ url: at(path), changeFrequency: "monthly" as const, priority })),
    ...GUIDES.map((g) => ({ url: at(`/guides/${g.slug}`), lastModified: g.updated, changeFrequency: "monthly" as const, priority: 0.6 })),
    { url: at("/compare/topoluma-vs-topoexport"), lastModified: UPDATED, changeFrequency: "monthly" as const, priority: 0.7 },
  ];
}
