import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { GUIDES } from "@/lib/guides";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Guides: contours, DEM, CAD and BIM terrain workflows",
  description: "Practical guides for architects, surveyors, engineers and GIS users: exporting contour lines to DXF, turning a DEM into CAD contours, terrain in Revit and ArchiCAD, and choosing a contour interval.",
  path: "/guides",
});

const date = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default function GuidesPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <Breadcrumbs items={[{ name: "Guides", href: "/guides" }]} />
      <h1 className="mt-6 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Guides</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">Workflows for getting terrain and site context into CAD, BIM and GIS, and for judging how far the data can be trusted. For the studio itself, see the <Link href="/help" className="font-medium text-accent hover:underline">user guide</Link>.</p>
      <ul className="mt-10 grid gap-4">
        {GUIDES.map((g) => (
          <li key={g.slug}>
            <Link href={`/guides/${g.slug}`} className="group block rounded-2xl border border-border bg-surface p-6 transition-colors hover:border-border-strong">
              <h2 className="flex items-start gap-2 text-lg font-semibold">{g.title}<ArrowRight className="mt-1.5 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden /></h2>
              <p className="mt-1.5 text-[15px] text-muted">{g.description}</p>
              <p className="mt-3 text-xs text-subtle"><time dateTime={g.updated}>{date(g.updated)}</time> · {g.minutes} min read</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
