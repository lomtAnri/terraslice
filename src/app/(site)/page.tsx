import { ArrowRight, ArrowUpRight, Box, Check, Crosshair, Globe2, Layers3, MousePointerSquareDashed, Printer, Ruler, ScanLine, SlidersHorizontal } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HeroArt } from "@/components/site/hero-art";
import { SocialSection } from "@/components/site/social-links";
import { ButtonLink } from "@/components/ui/button";
import { PLANS, type PlanId } from "@/lib/billing/plans";
import { cn } from "@/lib/cn";
import { EXPORT_FORMATS, FORMAT_INFO, MAX_AREA_KM2 } from "@/lib/settings";
import { ldJson, organizationLd, pageMetadata, websiteLd } from "@/lib/seo";
import { SITE } from "@/lib/site";

// the home title names what people search for; the brand line stays in Open Graph and the hero
export const metadata: Metadata = pageMetadata({
  title: "TOPOLUMA — Contour lines, 3D terrain and site analysis for any site",
  description: "Site analysis software for architects and landscape designers: draw an area anywhere on Earth and get contours, 3D terrain, buildings, sections, analysis diagrams and massing, ready for CAD, BIM and 3D printing. Free during the beta.",
  path: "/",
  absoluteTitle: true,
});

const FACTS = [
  ["Worldwide", "coverage, no country list"],
  ["≈30 m → 1 m", "elevation, national lidar where open"],
  [`${MAX_AREA_KM2} km²`, "per area"],
  [`${EXPORT_FORMATS.length} formats`, "in one ZIP with a README"],
] as const;

const FEATURES = [
  { icon: Globe2, title: "Anywhere on Earth", body: "Global elevation and OpenStreetMap mean the same workflow in Tbilisi, Lisbon, Lagos or Lima — no coverage map to check first." },
  { icon: Layers3, title: "Live 2D and 3D preview", body: "Contours, buildings, roads, water and terrain on the map before you export. Switch to 3D to read the slope of the site." },
  { icon: SlidersHorizontal, title: "Site analysis board", body: "Figure-ground, heights, uses, walking distance, noise, sun, shadow and wind diagrams drawn from the data, with legends and scale bars." },
  { icon: Crosshair, title: "Georeferenced or local", body: "UTM coordinates for surveys and GIS, or a clean local origin for modelling. IFC files carry their map conversion." },
  { icon: Ruler, title: "Site plan and massing", body: "Draw the proposal in metres with CAD precision over the real surroundings, test massing against FAR, coverage and height limits, and download a sheet, a report or a 3D model." },
  { icon: Printer, title: "CAD, BIM and 3D print", body: "DXF on named layers, true-scale PDF and SVG, IFC, OBJ and watertight STL. Projects, imports and saved files stay in your account." },
];

const STEPS = [
  { icon: MousePointerSquareDashed, title: "Pick the site", body: `Search a place, then draw or type the area — up to ${MAX_AREA_KM2} km².` },
  { icon: SlidersHorizontal, title: "Tune the layers", body: "Contours, buildings, roads, water, vegetation and trees. The preview follows your settings." },
  { icon: ScanLine, title: "Cut and analyse", body: "Two clicks for a section; sun, wind and site diagrams from the same model." },
  { icon: Box, title: "Export", body: "Any formats in one ZIP with coordinates and sources documented — or keep it in your files." },
];

const SOFTWARE = ["AutoCAD", "Revit", "ArchiCAD", "SketchUp", "Rhino", "Blender", "Vectorworks", "BricsCAD", "QGIS", "Illustrator", "Inkscape", "PrusaSlicer"];

const FAQ: { q: string; a: string; link?: { href: string; label: string } }[] = [
  { q: "Is TOPOLUMA free?", a: "Yes — the studio and all exports are free while TOPOLUMA is in beta. An account is only needed to save projects, keep files and an export history." },
  { q: "Where does the data come from?", a: "Elevation comes from Mapterhorn, which combines the Copernicus GLO-30 model (about 30 m, worldwide) with more than a hundred higher-resolution national models, with Terrain Tiles on AWS as a fallback. Buildings, roads, water, vegetation and trees come from OpenStreetMap. See the data page for details." },
  { q: "How accurate are the contours?", a: "Outside countries with open lidar the elevation grid is typically 30 m, so contours describe the general shape of the land well but will not show retaining walls, terraces or small earthworks. For design development and approvals you still need a site survey." },
  { q: "How large can an area be?", a: `Up to ${MAX_AREA_KM2} km² per export. Dense city centres export fastest below about 4 km².` },
  { q: "Which coordinate systems are supported?", a: "Local coordinates with the origin at the south-west corner or the centre of the area (true north up), or the UTM zone of the site (WGS 84). 3D models always use local coordinates; IFC adds a map conversion to UTM." },
  { q: "Can I use the exports commercially?", a: "Yes. OpenStreetMap data is licensed under the ODbL, which allows commercial use as long as you credit “© OpenStreetMap contributors”. Every export includes the attribution." },
  { q: "Is TOPOLUMA an alternative to TopoExport?", a: `Yes. Both turn a place on the map into CAD, BIM and 3D files. TOPOLUMA is free during the beta for areas up to ${MAX_AREA_KM2} km² and adds site analysis and a site plan editor; TopoExport has finer data in some countries, cadastral parcels and Revit files. TOPOLUMA is not affiliated with TopoExport.`, link: { href: "/compare/topoluma-vs-topoexport", label: "See the full comparison" } },
  { q: "Which software can open the files?", a: "DXF opens in AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks, Rhino and SketchUp Pro. OBJ and STL open in almost every 3D tool and slicer. IFC opens in ArchiCAD, Revit, BlenderBIM and any IFC viewer." },
];

const PLAN_ORDER: PlanId[] = ["free", "pro", "studio"];

function Eyebrow({ children, center }: { children: React.ReactNode; center?: boolean }) {
  return <p className={cn("eyebrow flex items-center gap-2 !text-accent", center && "justify-center")}><span className="h-px w-5 bg-accent/60" />{children}{center && <span className="h-px w-5 bg-accent/60" />}</p>;
}

export default function Home() {
  // one graph: who publishes the site, the site itself, and the app (free while in beta)
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      organizationLd(),
      websiteLd(),
      {
        "@type": "SoftwareApplication",
        name: SITE.name,
        applicationCategory: "DesignApplication",
        operatingSystem: "Web",
        description: SITE.description,
        url: SITE.url,
        publisher: { "@id": `${SITE.url}#organization` },
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />

      {/* hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div aria-hidden="true" className="bg-survey-grid pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(80%_70%_at_50%_0%,black,transparent)]" />
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-16 sm:px-6 md:pt-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center animate-rise">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted shadow-soft">
              <span className="size-1.5 rounded-full bg-accent" /> Free during beta · works worldwide · no account needed to start
            </p>
            <h1 className="mt-6 text-balance text-[40px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-6xl lg:text-[68px]">
              Site analysis, contours and 3D terrain for any site.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-muted">
              For architects, landscape designers and planners. Draw an area anywhere on Earth and get contours, terrain, buildings, sections, analysis diagrams and massing figures, ready for AutoCAD, Revit, Rhino and the 3D printer, without hunting through data portals or setting up a GIS.
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/studio" size="lg">Open the studio <ArrowRight className="size-4" /></ButtonLink>
              <ButtonLink href="/signup" size="lg" variant="outline">Create a free account</ButtonLink>
            </div>
          </div>
          <div className="mx-auto mt-14 max-w-6xl animate-rise [animation-delay:120ms]">
            <HeroArt />
          </div>
          <dl className="mx-auto mt-12 grid max-w-5xl grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-4">
            {FACTS.map(([v, l]) => (
              <div key={v} className="bg-surface px-5 py-4">
                <dt className="sr-only">{l}</dt>
                <dd><span className="block font-mono text-[15px] font-medium tracking-tight text-fg">{v}</span><span className="text-[13px] text-muted">{l}</span></dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-label="Compatible software" className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-6 text-[13px] text-muted sm:px-6 lg:px-8">
          <span className="eyebrow">Opens in</span>
          {SOFTWARE.map((s) => <span key={s} className="font-medium">{s}</span>)}
        </div>
      </section>

      {/* features */}
      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
          <div className="max-w-md">
            <Eyebrow>Platform</Eyebrow>
            <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">One workspace from the first look to the base drawings.</h2>
            <p className="mt-4 text-muted">No hunting for data in ten portals: terrain, context, analysis and drawing in one place, in metres.</p>
            <Link href="/features" className="mt-6 inline-flex items-center gap-1 text-sm font-medium text-fg hover:text-accent">All features <ArrowUpRight className="size-4" /></Link>
          </div>
          <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <article key={title} className="group bg-surface p-6 transition-colors hover:bg-surface-2/40">
                <span className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-bg text-fg transition-colors group-hover:border-accent/40 group-hover:text-accent"><Icon className="size-[18px]" strokeWidth={1.75} /></span>
                <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* workflow */}
      <section className="border-y border-border bg-[#141618] text-[#ecebe6] dark:bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <p className="eyebrow flex items-center gap-2 !text-[#86ad8f]"><span className="h-px w-5 bg-[#86ad8f]/60" />Workflow</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">From a place name to CAD in four steps.</h2>
          <ol className="relative mt-14 grid gap-10 md:grid-cols-4 md:gap-6">
            <span aria-hidden="true" className="absolute left-0 right-0 top-[18px] hidden h-px bg-[repeating-linear-gradient(90deg,#3a3f42_0_6px,transparent_6px_12px)] md:block" />
            {STEPS.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="relative">
                <span className="relative inline-flex size-9 items-center justify-center rounded-lg border border-[#353b3d] bg-[#1c2022] text-[#ecebe6]"><Icon className="size-[18px]" strokeWidth={1.75} /></span>
                <p className="mt-5 font-mono text-[11px] tracking-[0.12em] text-[#8a908e]">STEP 0{i + 1}</p>
                <h3 className="mt-1 font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#a3a8a6]">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* sections */}
      <section id="sections" className="mx-auto grid max-w-7xl scroll-mt-20 items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div>
          <Eyebrow>Site sections</Eyebrow>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">Cut through the landscape in two clicks.</h2>
          <p className="mt-4 text-muted">Draw a line across the site and TOPOLUMA builds a true section: the ground profile, buildings cut by the plane, buildings and trees behind it in elevation, water levels, and where roads and rivers cross.</p>
          <ul className="mt-6 space-y-2.5 text-sm">
            {[
              "Vertical exaggeration from 1× to 10× with an honest datum",
              "Choose which side you look towards and how deep the elevation goes",
              "Hover the profile to read distance, elevation and slope",
              "Export each section as DXF, PDF, SVG or a CSV of the profile",
            ].map((t) => <li key={t} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-accent" /><span className="text-muted">{t}</span></li>)}
          </ul>
        </div>
        <figure className="rounded-2xl border border-border bg-surface p-5 shadow-soft">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold">Section A–A′</span>
            <span className="font-mono text-[11px] text-muted">1:2000 · 2× vertical</span>
          </div>
          <svg viewBox="0 0 600 240" className="w-full" role="img" aria-label="Example site section with terrain, buildings and trees">
            <g stroke="var(--border)" strokeWidth="1">{[40, 90, 140, 190].map((y) => <line key={y} x1="40" x2="590" y1={y} y2={y} />)}</g>
            <g fill="var(--subtle)" fontSize="11" fontFamily="var(--font-mono)">{["640", "620", "600", "580"].map((t, i) => <text key={t} x="34" y={44 + i * 50} textAnchor="end">{t}</text>)}</g>
            <rect x="300" y="52" width="44" height="64" fill="var(--surface-2)" stroke="var(--subtle)" />
            <rect x="420" y="76" width="60" height="60" fill="var(--surface-2)" stroke="var(--subtle)" />
            <path d="M40 200 C 110 194 150 170 200 150 S 280 100 330 108 S 420 140 470 130 S 560 100 590 98 L590 230 L40 230Z" fill="color-mix(in oklab, var(--contour) 20%, transparent)" />
            <path d="M40 200 C 110 194 150 170 200 150 S 280 100 330 108 S 420 140 470 130 S 560 100 590 98" fill="none" stroke="var(--contour)" strokeWidth="2.5" />
            <rect x="232" y="64" width="40" height="64" fill="var(--fg)" />
            <rect x="520" y="54" width="34" height="50" fill="var(--fg)" />
            {[150, 185, 380].map((x, i) => <g key={x}><line x1={x} x2={x} y1={[166, 146, 124][i]} y2={[140, 120, 98][i]} stroke="var(--muted)" strokeWidth="2" /><circle cx={x} cy={[130, 110, 88][i]} r="14" fill="color-mix(in oklab, var(--accent) 22%, var(--surface))" stroke="var(--accent)" /></g>)}
            <line x1="400" x2="400" y1="126" y2="92" stroke="var(--subtle)" /><text x="404" y="90" fontSize="11" fill="var(--muted)">Mtkvari</text>
          </svg>
          <figcaption className="mt-3 text-xs text-muted">Illustration of a section export. Cut buildings are solid; buildings behind the plane are outlined.</figcaption>
        </figure>
      </section>

      {/* formats */}
      <section id="formats" className="scroll-mt-20 border-y border-border bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <Eyebrow>Export formats</Eyebrow>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">The file your software expects.</h2>
              <p className="mt-4 text-muted">Layers follow CAD conventions, units are metres, and every download includes a README with the coordinate system and data sources.</p>
            </div>
            <p className="font-mono text-xs text-muted">metres · UTM or local · ODbL attribution included</p>
          </div>
          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {EXPORT_FORMATS.map((f) => (
              <div key={f} className="bg-bg p-5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold tracking-tight">{FORMAT_INFO[f].label}</span>
                  <span className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] tracking-wide text-muted">{FORMAT_INFO[f].kind}</span>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">{FORMAT_INFO[f].description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* pricing */}
      <section id="pricing" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Eyebrow center>Pricing</Eyebrow>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">Free while in beta.</h2>
          <p className="mt-4 text-muted">These plans are planned for launch and are not on sale yet. Nothing is charged without your explicit agreement.</p>
        </div>
        <div className="mx-auto mt-12 grid max-w-5xl gap-4 md:grid-cols-3">
          {PLAN_ORDER.map((id) => {
            const p = PLANS[id];
            const featured = id === "pro";
            return (
              <div key={id} className={cn("flex flex-col rounded-2xl border bg-surface p-6", featured ? "border-fg/80 shadow-float" : "border-border")}>
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">{p.name}</h3>
                  {featured && <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">Most chosen</span>}
                </div>
                <p className="mt-4"><span className="text-3xl font-semibold tracking-tight">{p.price == null ? "$0" : `$${(p.earlyPrice ?? p.price).toFixed(2)}`}</span>{p.price != null && <span className="text-sm text-muted"> / month, planned</span>}</p>
                <p className="mt-2 text-[13px] text-muted">{p.blurb}</p>
                <ul className="mt-5 flex-1 space-y-2 text-[13px]">
                  {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />{f}</li>)}
                </ul>
              </div>
            );
          })}
        </div>
        <p className="mt-8 text-center text-sm"><Link href="/pricing" className="inline-flex items-center gap-1 font-medium text-fg hover:text-accent">Compare plans <ArrowUpRight className="size-4" /></Link></p>
      </section>

      {/* faq */}
      <section id="faq" className="scroll-mt-20 border-t border-border bg-surface">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[1fr_2fr] lg:px-8">
          <div>
            <Eyebrow>FAQ</Eyebrow>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">Questions, answered</h2>
            <p className="mt-4 text-muted">More in the <Link href="/help" className="font-medium text-fg underline decoration-border-strong underline-offset-4 hover:decoration-fg">user guide</Link>.</p>
          </div>
          <div className="divide-y divide-border border-y border-border">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {f.q}
                  <span className="grid size-6 shrink-0 place-items-center rounded-md border border-border text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">{f.a}</p>
                {f.link && <Link href={f.link.href} className="mt-2 inline-flex min-h-8 items-center gap-1 text-sm font-medium text-fg hover:text-accent">{f.link.label} <ArrowUpRight className="size-4" /></Link>}
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* social profiles (shown only once real profile URLs are set in src/lib/social.ts) */}
      <SocialSection />

      {/* cta */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-[#24292b] bg-[#141618] px-8 py-16 text-[#ecebe6] sm:px-14">
          <svg aria-hidden="true" viewBox="0 0 600 300" className="absolute -right-24 -top-10 h-[130%] opacity-60">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <ellipse key={i} cx="420" cy="140" rx={40 + i * 36} ry={26 + i * 25} fill="none" stroke={i % 4 === 0 ? "#c3a274" : "#3a3530"} strokeWidth={i % 4 === 0 ? 1.4 : 0.8} />)}
            <ellipse cx="420" cy="140" rx="16" ry="11" fill="#86ad8f" />
          </svg>
          <h2 className="relative max-w-xl text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">Start your next site in the next five minutes.</h2>
          <p className="relative mt-3 max-w-xl text-[#a3a8a6]">Open the studio, search for your plot and download a base drawing before your coffee is cold.</p>
          <div className="relative mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/studio" size="lg" className="!bg-[#ecebe6] !text-[#141618] hover:!bg-white">Open the studio <ArrowRight className="size-4" /></ButtonLink>
            <ButtonLink href="/help" size="lg" variant="ghost" className="!text-[#ecebe6] hover:!bg-white/10">Read the guide</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
