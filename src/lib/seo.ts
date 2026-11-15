import { activeSocialProfiles } from "./social";
import { SITE } from "./site";

/** Absolute URL on the public site (structured data needs absolute addresses). */
export const abs = (path: string) => `${SITE.url}${path === "/" ? "" : path}`;

/** JSON for a <script type="application/ld+json">, safe to inline (no closing tags). */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

export const organizationLd = () => ({
  "@type": "Organization",
  "@id": `${abs("/")}#organization`,
  name: SITE.name,
  url: abs("/"),
  logo: abs("/icon.svg"),
  // only real, configured profiles (src/lib/social.ts); omitted while there are none
  ...(activeSocialProfiles().length ? { sameAs: activeSocialProfiles().map((p) => p.url) } : {}),
});

export const websiteLd = () => ({
  "@type": "WebSite",
  "@id": `${abs("/")}#website`,
  name: SITE.name,
  url: abs("/"),
  description: SITE.description,
  publisher: { "@id": `${abs("/")}#organization` },
  inLanguage: "en",
});

export interface Crumb { name: string; href: string }

export const breadcrumbLd = (items: Crumb[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(c.href) })),
});

/** An article (guide or comparison) with its real dates. */
export const articleLd = (a: { title: string; description: string; path: string; published: string; modified: string }) => ({
  "@type": "TechArticle",
  headline: a.title,
  description: a.description,
  url: abs(a.path),
  mainEntityOfPage: abs(a.path),
  datePublished: a.published,
  dateModified: a.modified,
  inLanguage: "en",
  author: { "@id": `${abs("/")}#organization` },
  publisher: { "@id": `${abs("/")}#organization` },
});
