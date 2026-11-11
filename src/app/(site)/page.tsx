import { ArrowRight, Box, Check, Crosshair, Globe2, Layers3, MousePointerSquareDashed, Printer, Ruler, ScanLine, SlidersHorizontal } from "lucide-react";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { HeroArt } from "@/components/site/hero-art";
import { EXPORT_FORMATS, FORMAT_INFO, MAX_AREA_KM2 } from "@/lib/settings";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const FEATURES = [
  { icon: Globe2, title: "Anywhere on Earth", body: "Global elevation models and OpenStreetMap mean the same workflow in Tbilisi, Lisbon, Lagos or Lima — no country list, no waiting for coverage." },
  { icon: Layers3, title: "Live 2D and 3D preview", body: "See contours, buildings, roads, water and terrain on the map before you export. Switch to 3D to read the slope of the site." },
  { icon: SlidersHorizontal, title: "Site analysis board", body: "Figure-ground, heights, uses, walking distance, noise, sun, shadow and wind diagrams drawn from the data, with legends and scale bars." },
  { icon: Crosshair, title: "Georeferenced or local", body: "Export in UTM coordinates for surveys and GIS, or with a clean local origin for modelling. IFC files carry their map conversion." },
  { icon: Ruler, title: "A site plan editor", body: "Draw the proposal in metres with CAD precision over the real surroundings, then download a vector PDF sheet or a rendered presentation." },
  { icon: Printer, title: "CAD, BIM and the 3D printer", body: "DXF on named layers, true-scale PDF and SVG, IFC with its map conversion, OBJ and watertight STL. Projects and imported files are saved." },
];

const STEPS = [
  { icon: MousePointerSquareDashed, title: "Pick the site", body: "Search a place, then draw or type the area — up to " + MAX_AREA_KM2 + " km²." },
  { icon: SlidersHorizontal, title: "Tune the layers", body: "Choose contours, buildings, roads, water, vegetation and trees. Preview updates as you change settings." },
  { icon: ScanLine, title: "Cut sections", body: "Click two points to cut a section. Buildings, trees, water and roads are drawn in automatically." },
  { icon: Box, title: "Export", body: "Pick any formats and download one ZIP with a README describing coordinates and sources." },
];

const SOFTWARE = ["AutoCAD", "Revit", "ArchiCAD", "SketchUp", "Rhino", "Blender", "Vectorworks", "BricsCAD", "QGIS", "Illustrator", "Inkscape", "Cura / PrusaSlicer"];

const FAQ = [
  { q: "Is Terraslice free?", a: "Yes — the studio and all exports are free while Terraslice is in beta. An account is only needed to save projects and keep an export history." },
  { q: "Where does the data come from?", a: "Elevation comes from Mapterhorn, which combines the Copernicus GLO-30 model (about 30 m, worldwide) with more than a hundred higher-resolution national models, with Terrain Tiles on AWS as a fallback. Buildings, roads, water, vegetation and trees come from OpenStreetMap. See the data page for details." },
  { q: "How accurate are the contours?", a: "Outside countries with open lidar the elevation grid is typically 30 m, so contours describe the general shape of the land well but will not show retaining walls, terraces or small earthworks. For design development and approvals you still need a site survey." },
  { q: "How large can an area be?", a: `Up to ${MAX_AREA_KM2} km² per export (for example 5 × 5 km). Dense city centres export fastest below about 4 km².` },
  { q: "Which coordinate systems are supported?", a: "Local coordinates with the origin at the south-west corner or the centre of the area (true north up), or the UTM zone of the site (WGS 84). 3D models always use local coordinates; IFC adds a map conversion to UTM." },
  { q: "Can I use the exports commercially?", a: "Yes. OpenStreetMap data is licensed under the ODbL, which allows commercial use as long as you credit “© OpenStreetMap contributors”. Every export includes the attribution." },
  { q: "Which software can open the files?", a: "DXF opens in AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks, Rhino and SketchUp Pro. OBJ and STL open in almost every 3D tool and slicer. IFC opens in ArchiCAD, Revit, BlenderBIM and any IFC viewer." },
];

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE.name,
    applicationCategory: "DesignApplication",
    operatingSystem: "Web",
    description: SITE.description,
    url: SITE.url,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_80%_0%,var(--accent-soft),transparent_70%)]" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 md:pt-20 lg:grid-cols-[1.02fr_1fr] lg:px-8">
          <div className="animate-rise">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted shadow-soft">
              <span className="size-1.5 rounded-full bg-success" /> Free during beta · works worldwide
            </p>
            <h1 className="mt-5 text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Site context for any place on Earth.
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-lg text-muted">
              Draw an area and get contours, terrain, buildings, roads, water and site sections — exported to DXF, PDF, SVG, STL, OBJ, IFC and GeoJSON in seconds.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/studio" size="lg">Open the studio <ArrowRight className="size-4" /></ButtonLink>
              <ButtonLink href="/signup" size="lg" variant="outline">Create a free account</ButtonLink>
            </div>
            <ul className="mt-8 grid max-w-lg grid-cols-2 gap-x-6 gap-y-2 text-sm text-muted">
              {["No install, runs in the browser", "8 export formats in one ZIP", "Sections with buildings and trees", `Areas up to ${MAX_AREA_KM2} km²`].map((t) => (
                <li key={t} className="flex items-center gap-2"><Check className="size-4 shrink-0 text-success" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="animate-rise [animation-delay:120ms]">
            <HeroArt />
          </div>
        </div>
      </section>

      <section aria-label="Compatible software" className="border-y border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-6 text-sm text-subtle sm:px-6 lg:px-8">
          <span className="font-medium text-muted">Opens in</span>
          {SOFTWARE.map((s) => <span key={s}>{s}</span>)}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-accent">Features</p>
          <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Everything you need to start a site, in one place.</h2>
          <p className="mt-4 text-lg text-muted">From the first look at a plot to the base drawings for a competition entry — without hunting for data in ten portals.</p>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <article key={title} className="group rounded-2xl border border-border bg-surface p-6 shadow-soft transition-shadow hover:shadow-float">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent"><Icon className="size-5" /></span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-accent">How it works</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">From a pin on the map to CAD in four steps.</h2>
          </div>
          <ol className="mt-12 grid gap-6 md:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="relative rounded-2xl border border-border bg-bg p-6">
                <span className="font-mono text-xs text-subtle">0{i + 1}</span>
                <Icon className="mt-3 size-6 text-accent" />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="sections" className="mx-auto grid max-w-7xl scroll-mt-20 items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div>
          <p className="text-sm font-semibold text-accent">Site sections</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Cut through the landscape in two clicks.</h2>
          <p className="mt-4 text-lg text-muted">Draw a line across the site and Terraslice builds a true section: the ground profile, buildings cut by the plane, buildings and trees behind it in elevation, water levels, and where roads and rivers cross.</p>
          <ul className="mt-6 space-y-3 text-sm">
            {[
              "Vertical exaggeration from 1× to 10× with an honest datum",
              "Choose which side you look towards and how deep the elevation goes",
              "Hover the profile to read distance, elevation and slope",
              "Export each section as DXF, PDF, SVG or a CSV of the profile",
            ].map((t) => <li key={t} className="flex gap-2.5"><Ruler className="mt-0.5 size-4 shrink-0 text-accent" /><span className="text-muted">{t}</span></li>)}
          </ul>
        </div>
        <figure className="rounded-2xl border border-border bg-surface p-5 shadow-soft">
          <svg viewBox="0 0 600 260" className="w-full" role="img" aria-label="Example site section with terrain, buildings and trees">
            <g stroke="var(--border)" strokeWidth="1">{[60, 110, 160, 210].map((y) => <line key={y} x1="40" x2="590" y1={y} y2={y} />)}</g>
            <g fill="var(--subtle)" fontSize="11" fontFamily="var(--font-mono)">{["640", "620", "600", "580"].map((t, i) => <text key={t} x="34" y={64 + i * 50} textAnchor="end">{t}</text>)}</g>
            <rect x="300" y="72" width="44" height="64" fill="var(--surface-2)" stroke="var(--subtle)" />
            <rect x="420" y="96" width="60" height="60" fill="var(--surface-2)" stroke="var(--subtle)" />
            <path d="M40 220 C 110 214 150 190 200 170 S 280 120 330 128 S 420 160 470 150 S 560 120 590 118 L590 250 L40 250Z" fill="color-mix(in oklab, var(--contour) 22%, transparent)" />
            <path d="M40 220 C 110 214 150 190 200 170 S 280 120 330 128 S 420 160 470 150 S 560 120 590 118" fill="none" stroke="var(--contour)" strokeWidth="2.5" />
            <rect x="232" y="84" width="40" height="64" fill="var(--fg)" />
            <rect x="520" y="74" width="34" height="50" fill="var(--fg)" />
            {[150, 185, 380].map((x, i) => <g key={x}><line x1={x} x2={x} y1={[186, 166, 144][i]} y2={[160, 140, 118][i]} stroke="#6b5a3e" strokeWidth="2" /><circle cx={x} cy={[150, 130, 108][i]} r="14" fill="#cfe3c3" stroke="#4f8a3a" /></g>)}
            <line x1="400" x2="400" y1="146" y2="112" stroke="var(--subtle)" /><text x="404" y="110" fontSize="11" fill="var(--muted)">Mtkvari</text>
            <text x="40" y="24" fontSize="15" fontWeight="700" fill="var(--fg)">Section A–A′</text>
            <text x="40" y="42" fontSize="11" fill="var(--muted)">1:2000 · vertical exaggeration 2×</text>
          </svg>
          <figcaption className="mt-3 text-xs text-muted">Illustration of a section export. Cut buildings are solid; buildings behind the plane are outlined.</figcaption>
        </figure>
      </section>

      <section id="formats" className="scroll-mt-20 border-y border-border bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-accent">Export formats</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">The file your software expects.</h2>
            <p className="mt-4 text-lg text-muted">Layers follow CAD conventions, units are metres, and every download includes a README with the coordinate system and data sources.</p>
          </div>
          <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {EXPORT_FORMATS.map((f) => (
              <div key={f} className="rounded-xl border border-border bg-bg p-5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{FORMAT_INFO[f].label}</span>
                  <span className="rounded-md bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-muted">{FORMAT_INFO[f].kind}</span>
                </div>
                <p className="mt-2 text-sm text-muted">{FORMAT_INFO[f].description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-24 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Questions, answered</h2>
        <div className="mt-8 divide-y divide-border rounded-2xl border border-border bg-surface">
          {FAQ.map((f) => (
            <details key={f.q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {f.q}
                <span className="grid size-6 shrink-0 place-items-center rounded-full border border-border text-muted transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-fg px-8 py-14 text-bg sm:px-14">
          <div aria-hidden="true" className="absolute -right-24 -top-24 size-80 rounded-full border-[28px] border-accent/30" />
          <div aria-hidden="true" className="absolute -right-8 -top-8 size-48 rounded-full border-[18px] border-accent/50" />
          <h2 className="relative max-w-xl text-3xl font-semibold tracking-tight">Start your next site in the next five minutes.</h2>
          <p className="relative mt-3 max-w-xl opacity-75">Open the studio, search for your plot and download a base drawing before your coffee is cold.</p>
          <div className="relative mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/studio" size="lg">Open the studio <ArrowRight className="size-4" /></ButtonLink>
            <ButtonLink href="/help" size="lg" variant="ghost" className="text-bg hover:bg-white/10">Read the guide</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
