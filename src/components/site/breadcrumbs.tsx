import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { breadcrumbLd, ldJson, type Crumb } from "@/lib/seo";

/** Visible breadcrumbs plus the matching BreadcrumbList for search engines. The last item is the current page. */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const all: Crumb[] = [{ name: "Home", href: "/" }, ...items];
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson({ "@context": "https://schema.org", ...breadcrumbLd(all) }) }} />
      <ol className="flex flex-wrap items-center gap-1 text-[13px] text-muted">
        {all.map((c, i) => (
          <li key={c.href} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5 text-subtle" aria-hidden />}
            {i === all.length - 1 ? <span aria-current="page" className="text-fg">{c.name}</span> : <Link href={c.href} className="hover:text-fg hover:underline">{c.name}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
