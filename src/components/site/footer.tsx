import Link from "next/link";
import { Logo } from "./logo";
import { SocialLinks } from "./social-links";

const COLS = [
  { title: "Product", links: [["/studio", "Studio"], ["/features", "Features"], ["/pricing", "Pricing"], ["/#formats", "Export formats"], ["/dashboard", "Dashboard"]] },
  { title: "Solutions", links: [["/solutions", "All solutions"], ["/solutions/contour-line-generator", "Contour line generator"], ["/solutions/topographic-map-generator", "Topographic map generator"], ["/solutions/elevation-profile-tool", "Elevation profiles"], ["/solutions/3d-terrain-generator", "3D terrain generator"], ["/solutions/architectural-site-analysis-software", "Site analysis for architects"], ["/solutions/massing-feasibility-study-tool", "Massing and feasibility"], ["/solutions/cad-terrain-export", "CAD terrain export"]] },
  { title: "Resources", links: [["/help", "User guide"], ["/guides", "Guides"], ["/data-sources", "Data & accuracy"], ["/help#cad", "Importing into CAD"], ["/compare/topoluma-vs-topoexport", "TopoExport alternative"], ["/compare", "All comparisons"], ["/#faq", "FAQ"]] },
  { title: "Company", links: [["/contact", "Contact"], ["/privacy", "Privacy"], ["/terms", "Terms"], ["/refunds", "Refunds and cancellation"], ["/cookies", "Cookies"], ["/data-sources#licences", "Licences"]] },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-bg">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)] lg:px-8">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-[13px] leading-relaxed text-muted">Terrain intelligence for architecture: contours, context, sections and analysis for any place on Earth — ready for CAD, BIM and 3D printing.</p>
          <SocialLinks className="pt-2" />
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <h3 className="eyebrow">{c.title}</h3>
            <ul className="mt-3 space-y-2">
              {c.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="text-[13px] text-muted transition-colors hover:text-fg">{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} TOPOLUMA. Map data © OpenStreetMap contributors (ODbL). Elevation: Mapterhorn (Copernicus GLO-30 and national models) and Terrain Tiles on AWS.</p>
          <p>Made for architects, landscape designers and planners.</p>
        </div>
      </div>
    </footer>
  );
}
