import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { SOLUTIONS } from "@/lib/solutions";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Features: contours, 3D terrain, site analysis, massing and CAD export",
  description: "Everything TOPOLUMA does: terrain and contours, OpenStreetMap context, elevation profiles, sun and wind, site analysis, a CAD-style site plan editor, massing and feasibility, and exports to DXF, PDF, SVG, IFC, OBJ, STL and Rhino.",
  path: "/features",
});

const GROUPS: { id: string; title: string; intro: string; items: [string, string][] }[] = [
  {
    id: "site", title: "Site and terrain", intro: "Pick any place on Earth and get its ground and surroundings in seconds.",
    items: [
      ["Area", "Search a place, paste coordinates or draw a rectangle up to 150 km², with exact width, height and centre."],
      ["Terrain and contours", "Elevation from Mapterhorn (Copernicus GLO-30 and national models); contours from 0.25 m to 100 m with index lines, labels and smoothing. About 30 m resolution in most of the world, down to about 1 m where national data exists."],
      ["Context from OpenStreetMap", "Buildings with heights, roads by class, paths, railways, water, vegetation and trees, kept for 7 days and refreshed on request."],
      ["Trees everywhere", "Tree cover from ESA WorldCover 10 m plus OpenStreetMap woods and parks, kept clear of buildings and roads."],
      ["3D", "Terrain with adjustable exaggeration, bridges as decks on columns, flat water, map, satellite or plain basemaps."],
    ],
  },
  {
    id: "analysis", title: "Analysis", intro: "The diagrams of a site analysis board, drawn from the data, with legends and scale.",
    items: [
      ["Sections", "Up to 12 sections with buildings cut on the line and trees and buildings in elevation behind, exported to DXF, PDF, SVG and CSV."],
      ["Sun and shadow", "A solid site model lit by the real sun for any date and time, with the sun path; insolation sheets for the solstices and equinoxes."],
      ["Wind", "Wind roses from five years of hourly ERA5 data (Open-Meteo), for the whole year or one season."],
      ["Site analysis diagrams", "Figure-ground, streets and green space, building heights, use and age, land use, walking distance, modelled road noise, shadows, hours of direct sun, elevation, slope and aspect, and a 3D sketch."],
      ["Parcel rules", "Area, sides and angles of a plot, setbacks per side, buildable area, and coverage, floor area ratio and height limits with local names (K-1/K-2 in Georgia, FAR in the US, GRZ/GFZ in Germany)."],
    ],
  },
  {
    id: "plan", title: "Site plan editor", intro: "A drawing board in metres over the site, with the precision of CAD and a presentation look without Photoshop.",
    items: [
      ["CAD precision", "Typed lengths and angles, offsets, Shift for 15°, snapping to corners, midpoints, edges and the grid, rotate around a base point as in AutoCAD."],
      ["Layers", "Add, rename, lock, hide, colour and order layers; copy an imported DXF, KML, GeoJSON or shapefile into editable layers."],
      ["Site elements", "Buildings with height and roof, trees and rows of trees, parking rows, ground finishes, and an eraser for the generated surroundings."],
      ["Presentation view", "Textures, lit tree canopies, shaded roofs and soft shadows from a chosen sun, ready for a board."],
      ["Sheets", "A4 to A0 at 1:50 to 1:10,000 or fitted. The drawing view is a true vector PDF or SVG with selectable text; images at 72 to 600 dpi."],
    ],
  },
  {
    id: "massing", title: "Massing and feasibility", intro: "Test how much fits on the site, in 3D on the real terrain, with the figures and the rules beside it.",
    items: [
      ["Volumes", "Draw buildings with the plan tools or generate one of eight typologies; set use, floors, floor-to-floor height and roof, stack volumes and push or pull them in 3D."],
      ["Figures", "Gross and net floor area, FAR, coverage, open space, dwellings, density, parking and heights, updated as you draw, with the formulas and assumptions shown."],
      ["Rules", "Height, storeys, FAR, coverage, green area, setbacks, separation, footprint, density, parking and drawn zones; failing volumes are coloured in 3D."],
      ["Scenarios", "Up to 12 options for one site, compared side by side, and a 3D presentation render with sun shadows."],
      ["Outputs", "XLSX with live formulas, a PDF report, Rhino .3dm and GeoJSON; the massing also goes into the site's DXF, OBJ, STL and IFC, and into a read-only 3D link to share."],
    ],
  },
  {
    id: "export", title: "Exports", intro: "Files that open where you work, at a true scale and with their coordinates stated.",
    items: [
      ["CAD", "DXF R12 2D on named layers in metres, and DXF 3D faces."],
      ["Drawings", "Vector PDF and SVG plans at a true scale with title block, north arrow and scale bar, A4 to A0."],
      ["BIM and 3D", "IFC 4 with a map conversion to UTM, OBJ (Z-up or Y-up), watertight STL for printing, and Rhino .3dm for massing."],
      ["GIS", "GeoJSON in WGS 84; local coordinates from the south-west corner or the centre, or UTM."],
      ["Your files", "Import DXF, GeoJSON, KML, KMZ and shapefiles with their coordinate system; they are saved with the project."],
    ],
  },
];

export default function FeaturesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
      <header className="max-w-3xl">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Features: terrain, site analysis, site plans and massing in one browser tool</h1>
        <p className="mt-4 text-lg text-muted">From choosing a site to a printed board: terrain, context, analysis, a site plan and the files for your CAD, BIM and GIS software, in the browser.</p>
        <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2 text-sm">
          {GROUPS.map((g) => <a key={g.id} href={`#${g.id}`} className="rounded-full border border-border px-3 py-1 text-muted hover:text-fg">{g.title}</a>)}
        </nav>
      </header>
      {GROUPS.map((g) => (
        <section key={g.id} id={g.id} className="mt-16 scroll-mt-24">
          <h2 className="text-2xl font-semibold tracking-tight">{g.title}</h2>
          <p className="mt-2 max-w-2xl text-muted">{g.intro}</p>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map(([t, d]) => (
              <div key={t} className="rounded-2xl border border-border bg-surface p-5">
                <dt className="font-medium">{t}</dt>
                <dd className="mt-1.5 text-sm text-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <section className="mt-16">
        <h2 className="text-xl font-semibold tracking-tight">By task</h2>
        <p className="mt-2 text-sm text-muted">Each task has its own page with what you get, the steps and the limits of the data. <Link href="/solutions" className="font-medium text-accent hover:underline">See all solutions</Link>.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SOLUTIONS.map((s) => <li key={s.slug}><Link href={`/solutions/${s.slug}`} className="text-sm font-medium text-accent hover:underline">{s.title}</Link></li>)}
        </ul>
      </section>
      <div className="mt-16 flex flex-wrap gap-3">
        <ButtonLink href="/studio" size="lg">Open the studio <ArrowRight className="size-4" /></ButtonLink>
        <ButtonLink href="/data-sources" size="lg" variant="outline">Data sources and accuracy</ButtonLink>
      </div>
    </div>
  );
}
