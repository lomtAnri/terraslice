import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { CHECKED_LABEL } from "@/lib/compare/topoexport";
import { SITE } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Compare TOPOLUMA with other terrain export tools",
  description: "How TOPOLUMA compares with other tools that export topography, contours and site models to CAD, BIM and 3D formats, with each tool's facts taken from its own website.",
  path: "/compare",
});

const COMPARISONS = [
  { href: "/compare/topoluma-vs-topoexport", title: "TopoExport alternative: TOPOLUMA vs TopoExport", body: "Prices, area limits, terrain data, formats, sections and analysis side by side, and when each one is the better choice.", checked: CHECKED_LABEL },
];

export default function ComparePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <Breadcrumbs items={[{ name: "Compare", href: "/compare" }]} />
      <h1 className="mt-6 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Compare {SITE.name}</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">Honest comparisons with other topographic and terrain export tools. Each competitor&apos;s details come from its own website, with the date we checked them, and each page says where the other tool is the better choice.</p>
      <ul className="mt-10 grid gap-4">
        {COMPARISONS.map((c) => (
          <li key={c.href}>
            <Link href={c.href} className="group block rounded-2xl border border-border bg-surface p-6 transition-colors hover:border-border-strong">
              <h2 className="flex items-center gap-2 text-lg font-semibold">{c.title}<ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden /></h2>
              <p className="mt-1.5 text-[15px] text-muted">{c.body}</p>
              <p className="mt-3 text-xs text-subtle">Checked {c.checked}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
