import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { guideBySlug, GUIDES } from "@/lib/guides";
import { articleLd, ldJson } from "@/lib/seo";

export const dynamicParams = false;
export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = guideBySlug((await params).slug);
  if (!g) return {};
  const url = `/guides/${g.slug}`;
  return {
    title: g.title,
    description: g.description,
    alternates: { canonical: url },
    openGraph: { title: g.title, description: g.description, url, type: "article", publishedTime: g.published, modifiedTime: g.updated },
  };
}

const date = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const g = guideBySlug((await params).slug);
  if (!g) notFound();
  const path = `/guides/${g.slug}`;
  const ld = { "@context": "https://schema.org", ...articleLd({ title: g.title, description: g.description, path, published: g.published, modified: g.updated }) };
  const related = g.related.map(guideBySlug).filter((x): x is NonNullable<typeof x> => !!x);
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <Breadcrumbs items={[{ name: "Guides", href: "/guides" }, { name: g.short, href: path }]} />
      <header className="mt-6 border-b border-border pb-8">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{g.title}</h1>
        <p className="mt-4 text-lg text-muted">{g.description}</p>
        <p className="mt-3 text-sm text-subtle">Updated <time dateTime={g.updated}>{date(g.updated)}</time> · {g.minutes} min read</p>
      </header>
      <div className="mt-8 space-y-5 text-[15px] leading-relaxed text-fg/90 [&_a]:font-medium [&_a]:text-accent hover:[&_a]:underline [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_h2]:mt-12 [&_h2]:scroll-mt-24 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:ml-5 [&_li]:pl-1 [&_ol>li]:list-decimal [&_ul>li]:list-disc [&_ol]:space-y-2 [&_ul]:space-y-1.5 [&_table]:w-full [&_table]:text-sm [&_td]:border-t [&_td]:border-border [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_th]:pb-2 [&_th]:pr-4 [&_th]:text-left [&_th]:font-medium [&_th]:text-muted">
        {g.body}
      </div>
      <aside className="mt-14 rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Try it on your own site</h2>
        <p className="mt-1.5 text-[15px] text-muted">Search a place, generate the preview and download DXF, IFC, OBJ or STL. No account is needed while TOPOLUMA is in beta.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href="/studio">Open the studio <ArrowRight className="size-4" /></ButtonLink>
          <ButtonLink href="/features" variant="outline">All features</ButtonLink>
        </div>
      </aside>
      {related.length > 0 && (
        <nav aria-label="Related guides" className="mt-10">
          <h2 className="text-sm font-semibold">Related guides</h2>
          <ul className="mt-3 space-y-2">
            {related.map((r) => <li key={r.slug}><Link href={`/guides/${r.slug}`} className="text-[15px] font-medium text-accent hover:underline">{r.title}</Link></li>)}
            <li><Link href="/compare/topoluma-vs-topoexport" className="text-[15px] font-medium text-accent hover:underline">TopoExport alternative: TOPOLUMA vs TopoExport compared</Link></li>
          </ul>
        </nav>
      )}
    </article>
  );
}
