import type { Metadata } from "next";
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
  // a raster logo of at least 112 px, as Google asks for the Organization logo
  logo: abs("/icon1.png"),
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

/** The site's share image (src/app/opengraph-image.tsx), for pages that set their own Open Graph block. */
export const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: `${SITE.name} — contours, 3D terrain and site analysis for any site` };

/**
 * Metadata for one public page: title, description and canonical, plus Open Graph and X/Twitter
 * tags that describe this page (not the home page) and always carry the share image. A page that
 * sets `openGraph` replaces the layout's block entirely, so every page goes through here.
 */
export function pageMetadata(p: {
  title: string;
  description: string;
  path: string;
  /** use the title as written, without the " · TOPOLUMA" suffix */
  absoluteTitle?: boolean;
  article?: { published: string; modified: string };
}): Metadata {
  const shown = p.absoluteTitle ? p.title : `${p.title} · ${SITE.name}`;
  return {
    title: p.absoluteTitle ? { absolute: p.title } : p.title,
    description: p.description,
    alternates: { canonical: p.path },
    openGraph: {
      siteName: SITE.name,
      locale: "en_US",
      title: shown,
      description: p.description,
      url: p.path,
      images: [OG_IMAGE],
      ...(p.article ? { type: "article" as const, publishedTime: p.article.published, modifiedTime: p.article.modified } : { type: "website" as const }),
    },
    twitter: { card: "summary_large_image", title: shown, description: p.description, images: [OG_IMAGE.url] },
  };
}
