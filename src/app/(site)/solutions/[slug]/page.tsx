import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { SITE } from "@/lib/site";
import { solutionBySlug, SOLUTIONS } from "@/lib/solutions";

export const dynamicParams = false;
export function generateStaticParams() {
  return SOLUTIONS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = solutionBySlug((await params).slug);
  if (!s) return {};
  return { title: s.title, description: s.description, alternates: { canonical: `/solutions/${s.slug}` }, openGraph: { title: `${s.title} · ${SITE.name}`, description: s.description, url: `/solutions/${s.slug}` } };
}

export default async function SolutionPage({ params }: { params: Promise<{ slug: string }> }) {
  const s = solutionBySlug((await params).slug);
  if (!s) notFound();
  // the closest pages first (hand-picked), then others to make up four links
  const picked = (s.related ?? []).map((slug) => solutionBySlug(slug)).filter((x): x is NonNullable<typeof x> => !!x && x.slug !== s.slug);
  const others = [...picked, ...SOLUTIONS.filter((x) => x.slug !== s.slug && !picked.includes(x))].slice(0, 4);
  // HowTo no longer earns rich results in Google, but it still describes the steps on the page accurately
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: s.title,
    description: s.description,
    step: s.steps.map((t, i) => ({ "@type": "HowToStep", position: i + 1, text: t })),
  };
  return (
    <article className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Breadcrumbs items={[{ name: "Features", href: "/features" }, { name: s.title, href: `/solutions/${s.slug}` }]} />
      <h1 className="mt-6 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{s.title}</h1>
      <p className="mt-4 text-lg text-muted">{s.intro}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <ButtonLink href="/studio" size="lg">Try it in the studio <ArrowRight className="size-4" /></ButtonLink>
        <ButtonLink href={s.guide} size="lg" variant="outline">How it works</ButtonLink>
      </div>

      <h2 className="mt-14 text-xl font-semibold tracking-tight">What you get</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {s.points.map(([t, d]) => (
          <div key={t} className="rounded-2xl border border-border bg-surface p-5">
            <dt className="flex items-center gap-2 font-medium"><Check className="size-4 text-accent" aria-hidden />{t}</dt>
            <dd className="mt-1.5 text-sm text-muted">{d}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-14 text-xl font-semibold tracking-tight">How to do it</h2>
      <ol className="mt-4 space-y-2 pl-5 text-[15px] [&>li]:list-decimal">
        {s.steps.map((t) => <li key={t}>{t}</li>)}
      </ol>

      <h2 className="mt-14 text-xl font-semibold tracking-tight">Limits to know</h2>
      <p className="mt-3 text-[15px] text-muted">{s.limits} More on the <Link href="/data-sources" className="font-medium text-accent hover:underline">data and accuracy</Link> page.</p>

      <h2 className="mt-14 text-xl font-semibold tracking-tight">Related</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {others.map((o) => <li key={o.slug}><Link href={`/solutions/${o.slug}`} className="inline-flex min-h-8 items-center text-sm font-medium text-accent hover:underline">{o.title}</Link></li>)}
        <li><Link href="/guides" className="inline-flex min-h-8 items-center text-sm font-medium text-accent hover:underline">Guides: contours, DEM, CAD and BIM workflows</Link></li>
      </ul>
    </article>
  );
}
