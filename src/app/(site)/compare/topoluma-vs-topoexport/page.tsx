import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { CHECKED, CHECKED_LABEL, FAQ, ROWS, SOURCES, TOPOEXPORT_STRENGTHS, TOPOLUMA_STRENGTHS, UPDATED } from "@/lib/compare/topoexport";
import { articleLd, ldJson, pageMetadata } from "@/lib/seo";
import { SITE } from "@/lib/site";

const PATH = "/compare/topoluma-vs-topoexport";
const TITLE = "TopoExport alternative: TOPOLUMA vs TopoExport, compared honestly";
const DESCRIPTION = "Looking for a TopoExport alternative? TOPOLUMA and TopoExport both turn a place into CAD and 3D files. Prices, area limits, terrain data, formats and analysis side by side, with where each one is the better choice.";

export const metadata: Metadata = pageMetadata({
  title: "TopoExport alternative — TOPOLUMA vs TopoExport compared",
  description: DESCRIPTION,
  path: PATH,
  absoluteTitle: true,
  article: { published: CHECKED, modified: UPDATED },
});

export default function CompareTopoExport() {
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      articleLd({ title: TITLE, description: DESCRIPTION, path: PATH, published: CHECKED, modified: UPDATED }),
      { "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  };
  return (
    <article className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <Breadcrumbs items={[{ name: "Compare", href: "/compare" }, { name: "TOPOLUMA vs TopoExport", href: PATH }]} />

      <header className="mt-6 max-w-3xl">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{TITLE}</h1>
        <p className="mt-4 text-lg text-muted">
          If you use TopoExport and are looking for an alternative, or are choosing between the two: both tools take a place on the map and give you files for CAD, BIM and 3D software. They differ in where their data is strongest, how far the free version goes and what else you can do with a site. Here is the comparison, with TopoExport&apos;s side taken from its own website.
        </p>
        <p className="mt-3 text-sm text-subtle">Checked on <time dateTime={CHECKED}>{CHECKED_LABEL}</time>. TopoExport is a trademark of its owner; {SITE.name} is not affiliated with or endorsed by TopoExport.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/studio" size="lg">Try {SITE.name} free <ArrowRight className="size-4" /></ButtonLink>
          <ButtonLink href="/pricing" size="lg" variant="outline">See pricing</ButtonLink>
        </div>
      </header>

      <section className="mt-12" aria-labelledby="what">
        <h2 id="what" className="text-xl font-semibold tracking-tight">What {SITE.name} does</h2>
        <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-fg/90">
          {SITE.name} is a browser studio for architects and landscape designers. You choose an area anywhere in the world and it builds the site: contours from open elevation models, buildings, roads, water and trees from OpenStreetMap, then sections, sun and wind studies, analysis diagrams and a site plan. Everything exports at a true scale to <Link href="/solutions/dxf-site-plan-export" className="font-medium text-accent hover:underline">DXF</Link>, PDF, SVG, <Link href="/solutions/3d-terrain-model-export" className="font-medium text-accent hover:underline">Rhino, IFC, SketchUp, STL and OBJ</Link>, LandXML, KML and GeoJSON. See the <Link href="/features" className="font-medium text-accent hover:underline">full feature list</Link>.
        </p>
      </section>

      <section className="mt-12" aria-labelledby="table">
        <h2 id="table" className="text-xl font-semibold tracking-tight">Side by side</h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <caption className="sr-only">{SITE.name} compared with TopoExport, as published on {CHECKED_LABEL}</caption>
            <thead className="bg-surface-2/60">
              <tr>
                <th scope="col" className="w-[18%] px-4 py-3 font-medium text-muted"> </th>
                <th scope="col" className="w-[41%] px-4 py-3 font-semibold">{SITE.name}</th>
                <th scope="col" className="w-[41%] px-4 py-3 font-semibold">TopoExport</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.topic} className="border-t border-border align-top">
                  <th scope="row" className="px-4 py-3 font-medium">{r.topic}</th>
                  <td className="px-4 py-3 text-fg/90">{r.topoluma}</td>
                  <td className="px-4 py-3 text-fg/90">{r.topoexport}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-subtle">TopoExport figures as published on its plans page; its prices may be shown in another currency in your region. {SITE.name}&apos;s plans after the beta are <Link href="/pricing" className="underline">planned and not on sale yet</Link>.</p>
      </section>

      <section className="mt-12 grid gap-5 md:grid-cols-2" aria-label="Which one to choose">
        <div className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-lg font-semibold">Choose TopoExport when you need</h2>
          <ul className="mt-4 space-y-2.5 text-[15px]">
            {TOPOEXPORT_STRENGTHS.map((t) => <li key={t} className="flex gap-2"><Check className="mt-1 size-4 shrink-0 text-muted" aria-hidden />{t}</li>)}
          </ul>
        </div>
        <div className="rounded-2xl border border-accent bg-surface p-6 shadow-float">
          <h2 className="text-lg font-semibold">Choose {SITE.name} when you need</h2>
          <ul className="mt-4 space-y-2.5 text-[15px]">
            {TOPOLUMA_STRENGTHS.map((t) => <li key={t} className="flex gap-2"><Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden />{t}</li>)}
          </ul>
        </div>
      </section>

      <section className="mt-12 max-w-3xl" aria-labelledby="limits">
        <h2 id="limits" className="text-xl font-semibold tracking-tight">{SITE.name}&apos;s limits, honestly</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-fg/90">
          <li>Elevation is about 30 m in most of the world. National models make it much finer in many countries, but where none is open, small features such as terraces and retaining walls do not show. It is not a survey: see <Link href="/data-sources" className="font-medium text-accent hover:underline">data sources and accuracy</Link>.</li>
          <li>Map layers come from OpenStreetMap, so their completeness varies by place, and building heights are mapped for a minority of buildings.</li>
          <li>There are no cadastral parcels, roof shapes or Revit files, and no public API.</li>
          <li>{SITE.name} is in beta. After it, the free plan is planned to cover up to 3 saved projects with DXF and PDF exports; IFC, OBJ and STL are planned for Pro.</li>
        </ul>
      </section>

      <section className="mt-12 max-w-3xl" aria-labelledby="how">
        <h2 id="how" className="text-xl font-semibold tracking-tight">Try the same site in both</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-fg/90">
          The fairest test is your own project: export the same area from each and open the files in the software you use. In {SITE.name}, search the place or paste coordinates, set the area, generate the preview and download from the Export tab; no account is needed. The <Link href="/guides/export-contour-lines-to-dxf" className="font-medium text-accent hover:underline">contour export guide</Link> walks through it step by step, and <Link href="/guides/terrain-ifc-revit-archicad" className="font-medium text-accent hover:underline">this guide</Link> covers bringing the terrain into Revit and ArchiCAD.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/studio" size="lg">Open the studio <ArrowRight className="size-4" /></ButtonLink>
          <ButtonLink href="/signup" size="lg" variant="outline">Create a free account</ButtonLink>
        </div>
      </section>

      <section className="mt-12 max-w-3xl" aria-labelledby="faq">
        <h2 id="faq" className="text-xl font-semibold tracking-tight">Questions about switching from TopoExport</h2>
        <div className="mt-4 divide-y divide-border border-y border-border">
          {FAQ.map((f) => (
            <div key={f.q} className="py-4">
              <h3 className="font-medium">{f.q}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-fg/90">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mt-14 border-t border-border pt-6 text-sm text-muted">
        <h2 className="font-medium text-fg">Sources</h2>
        <ul className="mt-2 space-y-1">
          {SOURCES.map((s) => <li key={s.url}><a href={s.url} rel="nofollow noopener" target="_blank" className="hover:text-fg hover:underline">{s.label}</a> — checked {CHECKED_LABEL}</li>)}
        </ul>
        <p className="mt-3">Something out of date? <Link href="/contact" className="font-medium text-accent hover:underline">Tell us</Link> and we will correct it.</p>
      </footer>
    </article>
  );
}
