import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { GUIDES } from "@/lib/guides";
import { abs, ldJson, pageMetadata } from "@/lib/seo";
import { CLUSTERS, SOLUTIONS } from "@/lib/solutions";

export const metadata: Metadata = pageMetadata({
  title: "Solutions: contour, terrain, site analysis and massing tools",
  description: "What TOPOLUMA does, task by task: contour lines and topographic maps, elevation profiles and 3D terrain, site analysis, sun and shadow, site plans and massing, and CAD, BIM and GIS export for any site.",
  path: "/solutions",
});

/** The hub for the task pages: one link to each, grouped the way a project meets them. */
export default function SolutionsPage() {
  const ld = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "TOPOLUMA solutions",
    url: abs("/solutions"),
    isPartOf: { "@id": `${abs("/")}#website` },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: CLUSTERS.flatMap((c) => SOLUTIONS.filter((s) => s.cluster === c.id)).map((s, i) => ({ "@type": "ListItem", position: i + 1, url: abs(`/solutions/${s.slug}`), name: s.title })),
    },
  };
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <Breadcrumbs items={[{ name: "Solutions", href: "/solutions" }]} />
      <header className="mt-6 max-w-3xl">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Terrain, contour and site analysis tools, by task</h1>
        <p className="mt-4 text-lg text-muted">TOPOLUMA turns any place on Earth into the base of a design project: contours, terrain, the surrounding buildings and streets, analysis diagrams, a site plan and a massing study, ready for CAD, BIM, GIS and the 3D printer. Each page below covers one task: what you get, how to do it and the limits of the data.</p>
        <nav aria-label="Groups on this page" className="mt-6 flex flex-wrap gap-2 text-sm">
          {CLUSTERS.map((c) => <a key={c.id} href={`#${c.id}`} className="rounded-full border border-border px-3 py-1 text-muted hover:text-fg">{c.title}</a>)}
        </nav>
      </header>

      {CLUSTERS.map((c) => {
        const items = SOLUTIONS.filter((s) => s.cluster === c.id);
        if (!items.length) return null;
        return (
          <section key={c.id} id={c.id} aria-labelledby={`${c.id}-title`} className="mt-16 scroll-mt-24">
            <h2 id={`${c.id}-title`} className="text-2xl font-semibold tracking-tight">{c.title}</h2>
            <p className="mt-2 max-w-2xl text-muted">{c.intro}</p>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((s) => (
                <li key={s.slug}>
                  <Link href={`/solutions/${s.slug}`} className="group flex h-full flex-col rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-border-strong">
                    <span className="flex items-start justify-between gap-3 font-medium">{s.title}<ArrowUpRight className="size-4 shrink-0 text-muted transition-colors group-hover:text-accent" aria-hidden /></span>
                    <span className="mt-1.5 text-sm text-muted">{s.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <section aria-labelledby="guides-title" className="mt-16">
        <h2 id="guides-title" className="text-2xl font-semibold tracking-tight">Guides</h2>
        <p className="mt-2 max-w-2xl text-muted">Longer articles on the workflows behind these tasks.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {GUIDES.map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}`} className="inline-flex min-h-8 items-center text-sm font-medium text-accent hover:underline">{g.title}</Link></li>)}
        </ul>
      </section>

      <aside className="mt-16 rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Try it on your own site</h2>
        <p className="mt-1.5 text-[15px] text-muted">Open the studio, search a place and draw the area. No account is needed to generate and download while TOPOLUMA is in beta.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href="/studio">Open the studio <ArrowRight className="size-4" /></ButtonLink>
          <ButtonLink href="/features" variant="outline">All features</ButtonLink>
        </div>
      </aside>
    </div>
  );
}
