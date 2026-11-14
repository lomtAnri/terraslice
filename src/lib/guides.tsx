import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Guides: practical, technically careful articles for architects, surveyors, engineers and GIS
 * users. They describe what TOPOLUMA does as built (see the help page and the export code) and
 * general CAD/GIS practice; they make no claims about other products beyond what is public.
 */

export interface Guide {
  slug: string;
  title: string;
  /** shorter title for lists and breadcrumbs */
  short: string;
  description: string;
  published: string;
  updated: string;
  minutes: number;
  body: ReactNode;
  related: string[];
}

const A = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href}>{children}</Link>;

export const GUIDES: Guide[] = [
  {
    slug: "export-contour-lines-to-dxf",
    title: "How to export contour lines to DXF for AutoCAD and other CAD software",
    short: "Export contour lines to DXF",
    description: "A step-by-step workflow for getting contour lines of any site into AutoCAD, BricsCAD, Rhino or Vectorworks as a DXF at their real elevation, and how to choose interval, smoothing and coordinates.",
    published: "2026-11-14",
    updated: "2026-11-14",
    minutes: 7,
    related: ["dem-to-dxf-contours", "choosing-contour-interval", "terrain-ifc-revit-archicad"],
    body: (
      <>
        <p>Contour lines are the starting point of most site drawings. This guide takes you from a place on the map to a DXF that opens in your CAD program with every contour at its real height, and explains the few settings that decide whether the result is useful.</p>

        <h2 id="steps">The workflow in TOPOLUMA</h2>
        <ol>
          <li><strong>Choose the area.</strong> In the <A href="/studio">studio</A>, search an address, paste coordinates as <code>lat, lon</code>, or draw a rectangle. Keep the area close to what you will draw: a tighter area keeps the file small and the preview fast. Areas go up to 150 km².</li>
          <li><strong>Set the contours.</strong> Open <em>Layers → Contour lines</em>. Pick the interval (0.25 m to 100 m), how often an index line appears (every 2nd, 4th, 5th or 10th line), the smoothing and whether index lines carry elevation labels. The studio suggests an interval for the site&apos;s relief.</li>
          <li><strong>Generate the preview</strong> and check the contours on the map. Turn on the layers you also want in the drawing: buildings, roads, water, trees.</li>
          <li><strong>Choose the coordinates.</strong> In <em>Export → Coordinates</em>, pick <em>Local · SW</em> (origin at the south-west corner), <em>Local · centre</em>, or the site&apos;s <em>UTM</em> zone. See below for which to use.</li>
          <li><strong>Export.</strong> Tick <em>DXF 2D</em> and download. Several formats at once arrive as a ZIP with a README that states the coordinate system and the source data.</li>
        </ol>

        <h2 id="file">What is in the file</h2>
        <ul>
          <li><strong>DXF R12 (AC1009)</strong>, the most widely readable DXF version: AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks, Rhino, SketchUp Pro and QGIS all open it.</li>
          <li><strong>Units are metres.</strong> If your template is in millimetres, scale by 1000 on insert or set the insert units to metres.</li>
          <li><strong>Every contour is a polyline at its elevation</strong> (the Z of the polyline), so commands that read heights work straight away. Civil 3D, for example, can build a TIN surface from the contour polylines.</li>
          <li><strong>Named layers</strong>: <code>CONTOUR_MINOR</code>, <code>CONTOUR_INDEX</code>, <code>BUILDINGS</code>, <code>ROADS_MAJOR</code> and so on, so you can restyle a whole category at once.</li>
        </ul>

        <h2 id="coordinates">Local coordinates or UTM?</h2>
        <p>CAD programs lose precision far from the origin: with real-world coordinates in the hundreds of thousands of metres, snapping and display can start to jitter. That is why the default is a <strong>local</strong> origin at the south-west corner of the area, which keeps every number small. Use <strong>Local · centre</strong> if you prefer to draw around the middle of the site.</p>
        <p>Choose <strong>UTM</strong> when the drawing must line up with other georeferenced material: a survey, cadastral data or GIS layers in the same UTM zone. The export states the zone and its EPSG code, so you can check that it matches the other files.</p>

        <h2 id="settings">Interval and smoothing</h2>
        <p>The interval sets how much the drawing says, not how accurate it is. A 0.5 m interval over terrain data with a 30 m grid gives smooth, plausible lines, but they are interpolated between samples 30 m apart. Choose the interval for the scale of your drawing (see <A href="/guides/choosing-contour-interval">choosing a contour interval</A>) and read the accuracy from the data source: about 30 m in most of the world, down to about 1 m where a national model is open (<A href="/data-sources">data sources and accuracy</A>).</p>
        <p>Smoothing is applied to the terrain before contouring, which removes the stair-step look a coarse grid would otherwise give. Use light smoothing for drawings, more for presentation diagrams, and none if you want to see the raw shape of the data.</p>

        <h2 id="check">Before you rely on the drawing</h2>
        <ul>
          <li>Check a few spot heights against a known point, such as a benchmark or a survey of the plot.</li>
          <li>In cities and forests, global models such as Copernicus GLO-30 measure the surface of roofs and canopies in places, so ground levels can read several metres high.</li>
          <li>For design development and permits, survey the plot. Exported contours are context, not a survey.</li>
        </ul>
      </>
    ),
  },
  {
    slug: "dem-to-dxf-contours",
    title: "DEM to DXF: how elevation data becomes CAD contours",
    short: "DEM to DXF explained",
    description: "What a digital elevation model is, the difference between surface and terrain models, how contours are traced from a grid, and how to turn a DEM into DXF contours yourself in QGIS or in TOPOLUMA.",
    published: "2026-11-14",
    updated: "2026-11-14",
    minutes: 8,
    related: ["export-contour-lines-to-dxf", "choosing-contour-interval"],
    body: (
      <>
        <p>Almost every digital contour map starts as a grid of heights. Knowing how that grid is made, and what happens when it is turned into lines, tells you how far you can trust the contours in your drawing.</p>

        <h2 id="dem">What a DEM is</h2>
        <p>A <strong>digital elevation model</strong> is a raster: a regular grid where each cell holds one height. Its <strong>resolution</strong> is the size of a cell on the ground. A 30 m DEM has one height for every 30 × 30 m square, so a terrace, a ditch or a retaining wall narrower than that simply is not in it.</p>
        <p>Two kinds matter for site work:</p>
        <ul>
          <li><strong>DSM (digital surface model)</strong>: the top of whatever is there, including roofs and tree canopies. Satellite radar models such as SRTM and Copernicus GLO-30 are surface models, although in open land they are close to the ground.</li>
          <li><strong>DTM (digital terrain model)</strong>: the bare ground, with buildings and vegetation removed. National lidar surveys usually publish a DTM, often at 1 m or finer.</li>
        </ul>
        <p>Copernicus GLO-30 covers all land at about 30 m, and its product specification targets an absolute vertical accuracy better than 4 m at 90% confidence. National lidar models are far more precise, but only some countries publish them openly.</p>

        <h2 id="contouring">From grid to lines</h2>
        <p>Contours are traced by finding where the surface crosses each chosen height. Standard algorithms (marching squares and its variants) look at each grid cell, check which corners are above and below the height, and place line segments by interpolating along the cell edges. Joining the segments gives the contour polylines.</p>
        <p>Two consequences follow:</p>
        <ul>
          <li><strong>Lines between samples are estimates.</strong> With a 30 m grid, a contour is placed by linear interpolation between points 30 m apart. A finer interval adds lines, not information.</li>
          <li><strong>Coarse grids give stair-steps.</strong> Tracing a coarse grid directly produces angular, zig-zag lines. Smoothing the surface before tracing, as TOPOLUMA does, gives natural lines without moving them far from the data.</li>
        </ul>

        <h2 id="dxf">Writing the DXF</h2>
        <p>For CAD the useful form is a <strong>polyline per contour with its elevation</strong>. In DXF R12 that is a 2D polyline whose elevation is the contour height; every CAD program reads it, and terrain tools (Civil 3D surfaces, Revit toposolids, ArchiCAD meshes) can use the heights. A 3D model of the terrain is a different object: a mesh of triangular faces, which TOPOLUMA writes as <em>DXF 3D</em> faces, OBJ, STL or IFC.</p>

        <h2 id="qgis">Doing it yourself in QGIS</h2>
        <p>If you already have a DEM file (a GeoTIFF from a national portal, for example), QGIS can make the contours:</p>
        <ol>
          <li>Load the DEM and check its coordinate system and units in the layer properties.</li>
          <li>Run <em>Raster → Extraction → Contour</em> (the GDAL contour tool). Set the interval and keep the elevation attribute it writes.</li>
          <li>Optionally clip the result to your site and simplify or smooth it.</li>
          <li>Save the layer as DXF, or use <em>Project → Import/Export → Export Project to DXF</em>, and choose the elevation attribute so the polylines keep their heights.</li>
        </ol>
        <p>This gives you full control over the source data. The cost is time: finding the right DEM, reprojecting it, and assembling buildings and roads from other sources.</p>

        <h2 id="topoluma">Doing it in TOPOLUMA</h2>
        <p>TOPOLUMA reads elevation from Mapterhorn, which serves the best open model for each place: Copernicus GLO-30 everywhere and national models where they are open. It fills any gaps from coarser data (and tells you when it did), smooths, traces the contours at your interval and writes them to DXF with buildings, roads and water from OpenStreetMap on their own layers. The steps are in <A href="/guides/export-contour-lines-to-dxf">exporting contour lines to DXF</A>.</p>
      </>
    ),
  },
  {
    slug: "terrain-ifc-revit-archicad",
    title: "Bringing site terrain into Revit and ArchiCAD with IFC and DXF",
    short: "Terrain in Revit and ArchiCAD",
    description: "Two reliable ways to get a site's terrain and surroundings into Revit and ArchiCAD: link an IFC with the terrain mesh and context buildings, or build a toposolid or mesh from DXF contours.",
    published: "2026-11-14",
    updated: "2026-11-14",
    minutes: 7,
    related: ["export-contour-lines-to-dxf", "dem-to-dxf-contours"],
    body: (
      <>
        <p>BIM projects need the ground they stand on. There are two practical routes from open terrain data to a BIM model, and they suit different stages of a project.</p>

        <h2 id="routes">Two routes</h2>
        <ul>
          <li><strong>IFC</strong>: the terrain arrives as a mesh and the surrounding buildings as simple masses, already placed. Best for context, massing studies and views.</li>
          <li><strong>DXF contours</strong>: you build the terrain with the software&apos;s own tools (a Revit toposolid, an ArchiCAD mesh), so you can edit it, cut it and grade it. Best when the terrain becomes part of the design.</li>
        </ul>

        <h2 id="export">Exporting from TOPOLUMA</h2>
        <ol>
          <li>Set the area and generate the preview in the <A href="/studio">studio</A>. Keep <em>Terrain</em> and <em>Buildings</em> on in Layers: the 3D formats need at least one of them.</li>
          <li>In <em>Layers → 3D terrain surface</em>, choose the mesh resolution and, if the site is flat, a vertical exaggeration for presentation (leave it at 1× for BIM).</li>
          <li>In <em>Export</em>, tick <em>IFC 4</em> and <em>DXF 2D</em> and download both.</li>
        </ol>
        <p>The IFC file is IFC 4 with a map conversion to the site&apos;s UTM zone, so it states where it sits on the globe. The DXF is in metres, with contours at their elevation on <code>CONTOUR_MINOR</code> and <code>CONTOUR_INDEX</code>.</p>

        <h2 id="revit">Revit</h2>
        <ul>
          <li><strong>IFC:</strong> use <em>Insert → Link IFC</em>. Linking keeps the context separate from your model and easy to update.</li>
          <li><strong>DXF:</strong> use <em>Insert → Import CAD</em> with units set to metres and positioning <em>origin to origin</em>. In Revit 2024 and later, create a <em>Toposolid</em> from the imported contours (<em>Massing &amp; Site → Toposolid → Create from Import</em>); in earlier versions create a <em>Toposurface</em> from the import instance.</li>
          <li><strong>Placement:</strong> the IFC&apos;s map conversion describes UTM coordinates. How Revit applies it depends on the version and on how your project&apos;s shared coordinates are set up, so check the position against the survey point after linking.</li>
        </ul>

        <h2 id="archicad">ArchiCAD</h2>
        <ul>
          <li><strong>IFC:</strong> open or merge the IFC file; the terrain comes in as a mesh-like element and buildings as context masses.</li>
          <li><strong>DXF:</strong> use <em>File → Interoperability → Merge</em> with the 2D DXF and choose metres. Then trace the contours with the Mesh tool, or use the contours as a reference for your own site model.</li>
        </ul>

        <h2 id="other">Rhino, SketchUp and Blender</h2>
        <p>For modelling and visualisation, OBJ is usually simpler than IFC: choose Z-up for Rhino and SketchUp and Y-up for Blender. Rhino also opens the 2D DXF with every contour at its height.</p>

        <h2 id="limits">Limits to keep in mind</h2>
        <ul>
          <li>The terrain is only as fine as the source data: about 30 m in most of the world, finer where national models are open. It shows the shape of the land, not kerbs or retaining walls.</li>
          <li>Context buildings are extrusions of OpenStreetMap footprints, with mapped heights where they exist and a default height elsewhere.</li>
          <li>For the plot itself, replace the exported terrain with a survey before design development.</li>
        </ul>
      </>
    ),
  },
  {
    slug: "choosing-contour-interval",
    title: "Choosing a contour interval for a site plan",
    short: "Choosing a contour interval",
    description: "How drawing scale, slope and data accuracy decide the contour interval of a site plan, with a quick way to check line spacing on paper and typical intervals for common scales.",
    published: "2026-11-14",
    updated: "2026-11-14",
    minutes: 6,
    related: ["export-contour-lines-to-dxf", "dem-to-dxf-contours"],
    body: (
      <>
        <p>The contour interval is the height between two neighbouring contours. Too coarse and the site reads as flat; too fine and the lines merge into a grey mass. Three things decide the right value: the scale of the drawing, the steepness of the ground, and the accuracy of the data.</p>

        <h2 id="spacing">Check the spacing on paper</h2>
        <p>On a uniform slope, the horizontal distance between contours is the interval divided by the slope. On paper, divide that by the scale:</p>
        <ul>
          <li>Slope 10%, interval 1 m → contours 10 m apart → <strong>20 mm</strong> apart at 1:500, <strong>2 mm</strong> at 1:5,000.</li>
          <li>Slope 30%, interval 1 m → 3.3 m apart → 6.7 mm at 1:500, 0.7 mm at 1:5,000.</li>
        </ul>
        <p>As a working rule, lines closer than about 1 mm on paper start to merge. If the steepest part of your site falls below that, use a larger interval, or keep the interval and draw the minor lines thinner and lighter than the index lines.</p>

        <h2 id="typical">Typical intervals by scale</h2>
        <p>These are common starting points in architectural and landscape practice, not a standard. Adjust them for the relief of your site.</p>
        <table>
          <thead><tr><th>Drawing scale</th><th>Typical interval</th><th>Index line</th></tr></thead>
          <tbody>
            <tr><td>1:200 – 1:500</td><td>0.25 – 1 m</td><td>every 4th or 5th line</td></tr>
            <tr><td>1:1,000</td><td>1 m</td><td>every 5 m</td></tr>
            <tr><td>1:2,500</td><td>2 – 2.5 m</td><td>every 10 m</td></tr>
            <tr><td>1:5,000</td><td>5 m</td><td>every 25 m</td></tr>
            <tr><td>1:10,000</td><td>10 m</td><td>every 50 m</td></tr>
          </tbody>
        </table>
        <p>Pair the index line with the interval so that index lines fall on round heights: every 4th line for a 0.25 m or 2.5 m interval, every 5th for 1 m, 5 m or 10 m.</p>

        <h2 id="accuracy">Do not out-draw the data</h2>
        <p>An interval finer than the accuracy of the elevation data produces lines that look precise but are interpolated. With a 30 m global model, 0.5 m contours describe the general shape of a slope well, but cannot show a 1 m terrace. Where a national lidar model is available, fine intervals become meaningful. TOPOLUMA lets you choose 0.25 m to 100 m and suggests a value from the relief of your area; the <A href="/data-sources">data page</A> explains which model is used where.</p>

        <h2 id="slope">When contours are not enough</h2>
        <p>Contours show height; a <strong>slope map</strong> shows steepness directly, which is often what a design decision needs: where a path stays under 5%, where a building needs a stepped section, where the ground is too steep to build on. TOPOLUMA&apos;s analysis diagrams include elevation, slope and aspect for the same area, and <A href="/solutions/terrain-analysis-software">terrain analysis</A> describes them in more detail.</p>
      </>
    ),
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
