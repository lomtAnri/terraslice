import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { guideBySlug } from "@/lib/guides";
import { solutionBySlug, SOLUTIONS } from "@/lib/solutions";
import { abs, ldJson, pageMetadata } from "@/lib/seo";

export const dynamicParams = false;
export function generateStaticParams() {
  return SOLUTIONS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = solutionBySlug((await params).slug);
  if (!s) return {};
  return pageMetadata({ title: s.seoTitle ?? s.title, description: s.description, path: `/solutions/${s.slug}` });
}

export default async function SolutionPage({ params }: { params: Promise<{ slug: string }> }) {
  const s = solutionBySlug((await params).slug);
  if (!s) notFound();
  const path = `/solutions/${s.slug}`;
  // the closest pages first (hand-picked), then others to make up four links
  const picked = (s.related ?? []).map((slug) => solutionBySlug(slug)).filter((x): x is NonNullable<typeof x> => !!x && x.slug !== s.slug);
  const others = [...picked, ...SOLUTIONS.filter((x) => x.slug !== s.slug && !picked.includes(x))].slice(0, 4);
  const guides = (s.guides ?? []).map(guideBySlug).filter((g): g is NonNullable<typeof g> => !!g);
  // Google no longer shows HowTo (since 2023) or FAQ (since 7 May 2026) rich results. The markup stays because it
  // describes the page accurately: the steps and the FAQ mirror the visible text word for word.
  const graph: Record<string, unknown>[] = [
    {
      "@type": "HowTo",
      name: s.title,
      description: s.description,
      ...(s.image ? { image: abs(s.image.src) } : {}),
      step: s.steps.map((t, i) => ({ "@type": "HowToStep", position: i + 1, text: t })),
    },
  ];
  if (s.faq?.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${abs(path)}#faq`,
      mainEntity: s.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  }
  return (
    <article className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson({ "@context": "https://schema.org", "@graph": graph }) }} />
      <Breadcrumbs items={[{ name: "Solutions", href: "/solutions" }, { name: s.title, href: path }]} />
      <h1 className="mt-6 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{s.title}</h1>
      <p className="mt-4 text-lg text-muted">{s.intro}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <ButtonLink href="/studio" size="lg">Try it in the studio <ArrowRight className="size-4" /></ButtonLink>
        <ButtonLink href={s.guide} size="lg" variant="outline">How it works</ButtonLink>
      </div>

      {s.image && (
        <figure className="mt-10">
          {/* pre-sized WebP served as is, so no image optimisation quota is used */}
          <Image src={s.image.src} alt={s.image.alt} width={s.image.width} height={s.image.height} unoptimized priority
            className="mx-auto h-auto w-full max-w-2xl rounded-2xl border border-border bg-surface" />
          <figcaption className="mx-auto mt-2 max-w-2xl text-center text-xs text-muted">{s.image.caption}</figcaption>
        </figure>
      )}

      <h2 className="mt-14 text-xl font-semibold tracking-tight">What you get</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {s.points.map(([t, d]) => (
          <div key={t} className="rounded-2xl border border-border bg-surface p-5">
            <dt className="flex items-center gap-2 font-medium"><Check className="size-4 text-accent" aria-hidden />{t}</dt>
            <dd className="mt-1.5 text-sm text-muted">{d}</dd>
          </div>
        ))}
      </dl>

      {s.useCases?.length ? (
        <>
          <h2 className="mt-14 text-xl font-semibold tracking-tight">Who uses it, and for what</h2>
          <ul className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {s.useCases.map(([t, d]) => (
              <li key={t} className="text-[15px]"><span className="font-medium">{t}.</span> <span className="text-muted">{d}</span></li>
            ))}
          </ul>
        </>
      ) : null}

      <h2 className="mt-14 text-xl font-semibold tracking-tight">How to do it</h2>
      <ol className="mt-4 space-y-2 pl-5 text-[15px] [&>li]:list-decimal">
        {s.steps.map((t) => <li key={t}>{t}</li>)}
      </ol>

      <h2 className="mt-14 text-xl font-semibold tracking-tight">Limits to know</h2>
      <p className="mt-3 text-[15px] text-muted">{s.limits} More on the <Link href="/data-sources" className="font-medium text-accent hover:underline">data and accuracy</Link> page.</p>

      {s.faq?.length ? (
        <section aria-labelledby="faq" className="mt-14">
          <h2 id="faq" className="text-xl font-semibold tracking-tight">Questions</h2>
          <dl className="mt-4 divide-y divide-border border-y border-border">
            {s.faq.map((f) => (
              <div key={f.q} className="py-4">
                <dt className="font-medium">{f.q}</dt>
                <dd className="mt-1.5 text-[15px] text-muted">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <aside className="mt-14 rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Try it on your own site</h2>
        <p className="mt-1.5 text-[15px] text-muted">Search a place, draw the area and generate the preview. TOPOLUMA is free while it is in beta.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href="/studio">Open the studio <ArrowRight className="size-4" /></ButtonLink>
          <ButtonLink href="/solutions" variant="outline">All solutions</ButtonLink>
        </div>
      </aside>

      <h2 className="mt-14 text-xl font-semibold tracking-tight">Related</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {others.map((o) => <li key={o.slug}><Link href={`/solutions/${o.slug}`} className="inline-flex min-h-8 items-center text-sm font-medium text-accent hover:underline">{o.title}</Link></li>)}
        {guides.map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}`} className="inline-flex min-h-8 items-center text-sm font-medium text-accent hover:underline">Guide: {g.short}</Link></li>)}
        <li><Link href="/guides" className="inline-flex min-h-8 items-center text-sm font-medium text-accent hover:underline">Guides: contours, DEM, CAD and BIM workflows</Link></li>
      </ul>
    </article>
  );
}
