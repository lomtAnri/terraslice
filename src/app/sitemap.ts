import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { SOLUTIONS } from "@/lib/solutions";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: [string, number][] = [
    ["", 1], ["/studio", 0.9], ["/features", 0.8], ["/pricing", 0.7], ["/help", 0.7], ["/data-sources", 0.6],
    ...SOLUTIONS.map((s): [string, number] => [`/solutions/${s.slug}`, 0.6]),
    ["/signup", 0.5], ["/contact", 0.4], ["/login", 0.3], ["/privacy", 0.2], ["/terms", 0.2], ["/refunds", 0.2], ["/cookies", 0.2],
  ];
  return pages.map(([path, priority]) => ({ url: `${SITE.url}${path || "/"}`, changeFrequency: "monthly", priority }));
}
