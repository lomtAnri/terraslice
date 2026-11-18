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
  {
    slug: "3d-print-terrain-model-stl",
    title: "How to 3D print a terrain model from real elevation data (STL)",
    short: "3D print a terrain model",
    description: "Turn any site or mountain into a printable STL: choosing the print size, base thickness and vertical exaggeration, plus slicer settings for a clean terrain print.",
    published: "2026-11-16",
    updated: "2026-11-16",
    minutes: 8,
    related: ["free-dem-elevation-data-sources", "choosing-contour-interval", "terrain-ifc-revit-archicad"],
    body: (
      <>
        <p>A printed terrain model explains a site faster than any drawing: where the ground rises, where the valley runs, how a building would sit on the slope. This guide goes from a place on the map to an STL that slices without repairs, and explains the three numbers that decide whether the print looks right: the print size, the base and the vertical exaggeration.</p>

        <h2 id="steps">The workflow in TOPOLUMA</h2>
        <ol>
          <li><strong>Choose the area.</strong> In the <A href="/studio">studio</A>, search the place and draw a rectangle. The model is scaled by its longest side, so a square area uses a square print bed best.</li>
          <li><strong>Set the terrain.</strong> In <em>Layers → 3D terrain surface</em>, choose the mesh resolution (2 m to 50 m), the vertical exaggeration (1× to 5×) and the <em>Solid base (STL)</em>, the thickness below the lowest point of the terrain, in real-world metres.</li>
          <li><strong>Decide on buildings and trees.</strong> Buildings are extruded OpenStreetMap footprints; trees are small low-poly shapes. Both print well only at large scales (see below), so turn them off for a landscape model.</li>
          <li><strong>Generate the preview</strong> and look at the site in 3D view.</li>
          <li><strong>Export.</strong> In <em>Export</em>, tick <em>STL</em> and set <em>Print size (STL)</em>: the length of the longest side of the printed model in millimetres (20 to 2,000 mm). Leave it empty for a model at real size in metres. The download is a binary STL; the README states the units and the print size.</li>
        </ol>

        <h2 id="scale">Work out the scale first</h2>
        <p>Everything else follows from the scale of the print: the print size divided by the real length of the longest side.</p>
        <ul>
          <li>An area 3 km wide printed at 150 mm is at <strong>1:20,000</strong>: 1 mm on the print is 20 m on the ground.</li>
          <li>An area 600 m wide printed at 200 mm is at <strong>1:3,000</strong>: 1 mm is 3 m.</li>
        </ul>
        <p>The base thickness is entered in real metres because it belongs to the terrain, not to the printer. To get a base of a given printed thickness, multiply by the scale: <code>base in metres = printed base in mm × scale ÷ 1,000</code>. At 1:20,000, a 3 mm base needs 60 m; at 1:3,000 it needs 9 m. The default of 10 m is fine for small sites and too thin for large areas.</p>

        <h2 id="exaggeration">Vertical exaggeration</h2>
        <p>At small scales, real relief prints flatter than people expect. A hill rising 100 m is 5 mm tall at 1:20,000, which reads as texture rather than a hill. Exaggeration multiplies every height in the model to make the relief readable. As a starting point:</p>
        <table>
          <thead><tr><th>Terrain</th><th>Starting exaggeration</th></tr></thead>
          <tbody>
            <tr><td>High mountains (relief over 1,000 m in the area)</td><td>1× to 1.5×</td></tr>
            <tr><td>Hills and valleys</td><td>1.5× to 2×</td></tr>
            <tr><td>Gentle or flat land</td><td>2× to 3×, more for very flat sites</td></tr>
          </tbody>
        </table>
        <p>Say on the model or its label that the heights are exaggerated, and by how much. For a model used to judge slopes or views, keep it at 1×.</p>

        <h2 id="resolution">Mesh resolution and detail</h2>
        <p>The detail in a print is limited by three things: the elevation data, the mesh and the printer. In most of the world the data is <A href="/data-sources">Copernicus GLO-30</A>, one height every 30 m; in countries with open lidar it can be 1 m or finer. A 0.4 mm nozzle draws features down to roughly half a millimetre.</p>
        <ul>
          <li>At 1:20,000, one 30 m data cell is 1.5 mm on the print, so the data, not the printer, limits the detail. A 10 m or 20 m mesh is enough.</li>
          <li>At 1:3,000, one 30 m cell is 10 mm: the surface will look smooth and rounded. A finer mesh makes it smoother, not more detailed. Where lidar data exists, a 2 m or 5 m mesh shows real detail at this scale.</li>
          <li>For large areas the mesh is coarsened automatically so the file stays workable.</li>
        </ul>

        <h2 id="buildings">Buildings and trees</h2>
        <p>A 10 m building is 0.5 mm on a 1:20,000 print, below what most printers show cleanly, and trees are smaller still. Buildings start to read at around 1:5,000 and larger (towns and neighbourhoods), and become the point of the model at 1:1,000 to 1:2,000. Heights come from OpenStreetMap where they are mapped and from your default height elsewhere, so check the buildings that matter. The STL keeps buildings and trees as separate closed bodies standing on the terrain; most slicers merge them when slicing, and their repair function fixes the rest.</p>

        <h2 id="slicer">Slicer settings that work for terrain</h2>
        <ul>
          <li><strong>Units:</strong> a scaled STL is in millimetres, so it should import at the print size you set. An unscaled one is in metres and will look enormous.</li>
          <li><strong>Orientation:</strong> print flat on the base. Terrain has no overhangs, so supports are rarely needed.</li>
          <li><strong>Layer height:</strong> 0.1 to 0.15 mm makes the terracing of gentle slopes much less visible than 0.2 mm or more, at the cost of print time.</li>
          <li><strong>Infill:</strong> a terrain model is mostly solid volume, so 10% to 15% infill is enough and saves material. Use enough top layers to close the surface.</li>
          <li><strong>Contour bands:</strong> a filament change or a pause at chosen heights gives coloured height bands, like a printed hypsometric map. The layer height in the slicer tells you which layer matches which elevation.</li>
        </ul>

        <h2 id="limits">Limits</h2>
        <p>The model follows the elevation data, so it shows the shape of the land, not small features. Copernicus GLO-30 is a surface model: forests and dense cities can print as raised patches. The <A href="/guides/free-dem-elevation-data-sources">guide to free elevation data</A> explains the difference between surface and terrain models, and which data is used where.</p>
      </>
    ),
  },
  {
    slug: "free-dem-elevation-data-sources",
    title: "Free DEM and elevation data: where to download it, and which one to use",
    short: "Free DEM data sources",
    description: "Copernicus GLO-30, FABDEM, AW3D30, NASADEM, USGS 3DEP and national lidar compared: resolution, coverage, licence, and bare ground or treetops.",
    published: "2026-11-16",
    updated: "2026-11-16",
    minutes: 9,
    related: ["topographic-data-for-a-site", "dem-to-dxf-contours", "choosing-contour-interval"],
    body: (
      <>
        <p>Every contour, terrain mesh and slope map starts from a digital elevation model (DEM): a grid of heights. Several good ones are free, but they differ in resolution, coverage, licence, and in what they actually measure. This guide compares the main free datasets and helps you pick one for a site. Facts were checked against each provider&apos;s own documentation in November 2026.</p>

        <h2 id="dsm-dtm">Surface or terrain: the difference that matters most</h2>
        <ul>
          <li><strong>DEM</strong> is the general term for any grid of elevations.</li>
          <li>A <strong>DSM (digital surface model)</strong> measures the top of whatever is there: roofs, tree canopies, bridges. Most global satellite models are surface models.</li>
          <li>A <strong>DTM (digital terrain model)</strong> is the bare ground, with buildings and vegetation removed. National lidar surveys usually publish one.</li>
        </ul>
        <p>In open land the two are close. In a forest a DSM can put the &quot;ground&quot; at canopy height, many metres up, and in a city every block becomes a bump. For site design that means contours that wobble through a wood or a slope that is really a row of houses. If the site is wooded or built up, prefer a DTM or read the DSM with that in mind.</p>

        <h2 id="compare">The main free datasets</h2>
        <table>
          <thead><tr><th>Dataset</th><th>Type</th><th>Resolution</th><th>Coverage</th><th>Licence and access</th></tr></thead>
          <tbody>
            <tr><td>Copernicus DEM GLO-30</td><td>DSM</td><td>1 arc-second (about 30 m)</td><td>Global</td><td>Free and open licence; free registration, also on AWS Open Data</td></tr>
            <tr><td>Copernicus DEM GLO-90</td><td>DSM</td><td>3 arc-seconds (about 90 m)</td><td>Global</td><td>Free and open licence</td></tr>
            <tr><td>FABDEM</td><td>DTM (forests and buildings removed)</td><td>1 arc-second (about 30 m)</td><td>60° S to 80° N</td><td>CC BY-NC-SA 4.0: non-commercial; commercial licence from Fathom</td></tr>
            <tr><td>ALOS World 3D (AW3D30)</td><td>DSM</td><td>1 arc-second (about 30 m)</td><td>Global</td><td>Free for commercial and non-commercial use under JAXA&apos;s terms; registration</td></tr>
            <tr><td>NASADEM (reprocessed SRTM)</td><td>Surface (radar)</td><td>1 arc-second (about 30 m)</td><td>60° N to 56° S</td><td>US Government work; NASA Earthdata account</td></tr>
            <tr><td>USGS 3DEP</td><td>DTM (bare earth)</td><td>1 m from lidar where available; 1/3 arc-second (about 10 m) seamless</td><td>United States</td><td>Free, no use restrictions</td></tr>
            <tr><td>National lidar models</td><td>Usually DTM, often also DSM</td><td>About 0.5 m to 2 m</td><td>Countries that publish openly</td><td>Varies: open government licences, CC BY, and some non-commercial</td></tr>
          </tbody>
        </table>

        <h2 id="copernicus">Copernicus DEM</h2>
        <p>The <a href="https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM" target="_blank" rel="noopener">Copernicus DEM</a> is derived from the TanDEM-X radar mission and is the usual first choice for a global 30 m model. It is a surface model, edited to flatten water bodies and keep rivers flowing downhill. A 10 m version (EEA-10) covers Europe but is not released to the general public. A small number of GLO-30 tiles are not public; some services, such as Sentinel Hub, fill them with GLO-90. Heights are relative to the EGM2008 geoid.</p>

        <h2 id="fabdem">FABDEM</h2>
        <p><a href="https://data.bris.ac.uk/data/dataset/s5hqmjcdj8yo2ibzi9b4ew3sn" target="_blank" rel="noopener">FABDEM</a>, from the University of Bristol and Fathom, is Copernicus GLO-30 with tree and building heights removed by machine learning. It is the closest thing to a global bare-earth model at 30 m, and was designed with flood modelling in mind. The catch is the licence: CC BY-NC-SA 4.0 does not allow commercial use without a separate licence, which rules it out for much paid design work.</p>

        <h2 id="alos">ALOS World 3D (AW3D30)</h2>
        <p><a href="https://www.eorc.jaxa.jp/ALOS/en/dataset/aw3d30/aw3d30_e.htm" target="_blank" rel="noopener">AW3D30</a> is JAXA&apos;s free 30 m surface model, resampled from a commercial 5 m model built from optical stereo images taken by the ALOS satellite between 2006 and 2011. It needs a free account, and its optical source images could not see through clouds, snow or ice, so check its quality in such places. It is a good second opinion where Copernicus looks wrong.</p>

        <h2 id="nasadem">NASADEM and SRTM</h2>
        <p>SRTM, flown on the Space Shuttle in February 2000, was the standard free DEM for two decades. <a href="https://www.earthdata.nasa.gov/data/catalog/lpcloud-nasadem-hgt-001" target="_blank" rel="noopener">NASADEM</a> reprocesses the same radar data with better void filling and accuracy. It covers land between 60° N and 56° S, about 80% of the land surface. For most places Copernicus GLO-30 is newer and more accurate, but NASADEM&apos;s public-domain status keeps it useful.</p>

        <h2 id="3dep">USGS 3DEP (United States)</h2>
        <p>In the United States, the <a href="https://www.usgs.gov/3d-elevation-program/about-3dep-products-services" target="_blank" rel="noopener">3D Elevation Program</a> publishes bare-earth DEMs from lidar at 1 m where it has been flown, a seamless 1/3 arc-second (about 10 m) model for the whole country, and the lidar point clouds themselves, all free and without use restrictions through The National Map. For a US site it beats every global model.</p>

        <h2 id="national">National lidar elsewhere</h2>
        <p>A growing number of countries publish lidar terrain models openly, often at 0.5 m to 1 m: Switzerland&apos;s swissALTI3D, England&apos;s Environment Agency data, and many other national and regional surveys, so far mostly in Europe and North America. They are the best data you can get without commissioning a survey. Check each licence: many require attribution, such as the UK Open Government Licence, and a few are non-commercial.</p>

        <h2 id="choose">Which one to use</h2>
        <ul>
          <li><strong>A national lidar model exists for the site:</strong> use it. Nothing global comes close.</li>
          <li><strong>Global, commercial project:</strong> Copernicus GLO-30, checked against AW3D30 where the result looks odd.</li>
          <li><strong>Global, wooded or built-up site, non-commercial:</strong> FABDEM gives a better ground surface.</li>
          <li><strong>Large regional overview:</strong> GLO-90 is lighter and enough for maps at 1:100,000 and smaller.</li>
        </ul>
        <p>Whatever the source, a free DEM is a design base, not a survey. Vertical errors of several metres are normal for the 30 m global models, more in steep or forested terrain.</p>

        <h2 id="topoluma">How TOPOLUMA chooses</h2>
        <p>You do not need to download or merge tiles to use this data. TOPOLUMA reads terrain from <a href="https://mapterhorn.com" target="_blank" rel="noopener">Mapterhorn</a>, an open project that combines Copernicus GLO-30 worldwide with open national elevation models where they exist, and serves the best one for each place. The <A href="/data-sources">data sources page</A> lists the sources and their credits, and every export says which data was used. Draw an area in the <A href="/studio">studio</A> to get contours, a 3D model or slope diagrams from it; the <A href="/guides/dem-to-dxf-contours">DEM to DXF guide</A> covers doing the conversion yourself in QGIS.</p>
      </>
    ),
  },
  {
    slug: "topographic-data-for-a-site",
    title: "How to get topographic data for a site: survey, lidar or open data",
    short: "Topographic data for a site",
    description: "Where architects, landscape designers and engineers get the topography of a site at each stage of a project: a measured survey, national lidar, municipal contours or a global elevation model, what each one is good enough for, and how to check what you receive.",
    published: "2026-11-18",
    updated: "2026-11-18",
    minutes: 9,
    related: ["free-dem-elevation-data-sources", "choosing-contour-interval", "export-contour-lines-to-dxf"],
    body: (
      <>
        <p>&quot;Topographic data&quot; can mean three different things: a measured survey with spot levels, a set of contour lines, or a terrain model you can cut sections through. Which one you need depends on the stage of the project, and getting the wrong one is either expensive (a survey commissioned before the client has committed) or risky (a building set out from a 30 m satellite model). This guide goes through the usual sources in the order a project meets them.</p>

        <h2 id="stages">What each stage needs</h2>
        <table>
          <thead><tr><th>Stage</th><th>The question</th><th>Usually enough</th></tr></thead>
          <tbody>
            <tr><td>Site selection and feasibility</td><td>Is the site flat, sloping or steep, and which way does it face?</td><td>A global or national elevation model, as contours, slope maps and a few sections</td></tr>
            <tr><td>Concept design</td><td>Where do the building, access and garden sit on the slope?</td><td>National lidar where it exists; otherwise a global model, checked on a site visit</td></tr>
            <tr><td>Design development and permit</td><td>What are the levels at the boundary, the trees, the neighbours&apos; thresholds?</td><td>A measured topographic survey</td></tr>
            <tr><td>Construction</td><td>Where exactly does each corner and level go?</td><td>The survey, with setting-out by a surveyor</td></tr>
          </tbody>
        </table>
        <p>The rest of this guide is about where each kind of data comes from. The short version: use open data to decide, and a survey to build.</p>

        <h2 id="survey">1. A measured topographic survey</h2>
        <p>A land surveyor measures the site with a total station, GNSS receivers and, increasingly, drone photogrammetry or laser scanning, and draws the result: spot levels, contours, boundaries, buildings, kerbs, walls, trees, and often the covers of underground services. It is the only source that shows small features such as steps, retaining walls and the levels at a neighbour&apos;s door, and it is what planning authorities and contractors expect.</p>
        <p>When you commission one, agree in writing:</p>
        <ul>
          <li><strong>The coordinate system and height datum</strong>, ideally the national grid and the national height system, so the survey lines up with cadastral plans and other data.</li>
          <li><strong>The extent</strong>: a strip beyond the boundary is often worth more than it costs, because neighbouring levels and trees decide a lot.</li>
          <li><strong>The content</strong>: trees with trunk position, canopy spread and species where it matters; threshold and floor levels of neighbouring buildings; road and kerb levels at the access.</li>
          <li><strong>The format</strong>: DWG or DXF with named layers, contours as polylines at their heights, and a PDF that states the datum.</li>
        </ul>

        <h2 id="lidar">2. National and regional lidar</h2>
        <p>Many countries now publish airborne lidar surveys openly, usually as a bare-ground terrain model (DTM) on a grid of about 0.5 to 2 m, often with a surface model (DSM) and the point cloud as well. In the United States, USGS 3DEP covers much of the country; across Europe, national mapping agencies such as Switzerland&apos;s swisstopo and England&apos;s Environment Agency publish theirs. The <A href="/guides/free-dem-elevation-data-sources">guide to free DEM data</A> compares the main datasets and their licences.</p>
        <p>Lidar is the best data you can get without paying for a survey, and for concept design on an open site it is often enough. It is still a model: it smooths small steps, misses what lies under dense vegetation in places, and was flown on a date that may be years before any recent earthworks. The files come as GeoTIFF or ASCII grids, or LAS/LAZ point clouds, which need a GIS such as QGIS to turn into contours.</p>

        <h2 id="municipal">3. City, cadastral and planning portals</h2>
        <p>Before downloading anything global, check what the local authority publishes. Many city and regional GIS portals offer contours, spot heights, building outlines and street levels, sometimes as DXF. Cadastral registries publish parcel plans in the national coordinate system: in Georgia, for example, the Public Registry&apos;s cadastral drawings come as DXF in UTM. These are rarely complete topography, but they are local, often more detailed than a global model, and they tell you which coordinate system everyone else uses.</p>

        <h2 id="global">4. Global elevation models</h2>
        <p>Where nothing local is open, global models cover every site on land. The usual first choice is Copernicus GLO-30, with a grid of about 30 m. It is free and consistent everywhere, which makes it ideal for comparing sites and for the first look at a slope. Its limits follow from the grid and from what it measures: a 30 m cell cannot show a terrace or a ditch, and as a surface model it reads the tops of trees and buildings in places, so in a wood or a town the &quot;ground&quot; can sit several metres too high. Treat it as the shape of the land, not as levels.</p>

        <h2 id="drawings">5. Turning the data into drawings</h2>
        <p>Raw elevation data is a grid of numbers, not a drawing. You can convert it yourself in a GIS (the <A href="/guides/dem-to-dxf-contours">DEM to DXF guide</A> shows how in QGIS), or let a tool do the merging and tracing. In the <A href="/studio">TOPOLUMA studio</A> you draw the area and it reads the terrain from Mapterhorn, an open project that serves Copernicus GLO-30 worldwide and finer national models where they are open, so each site gets the best open model available for it without you downloading or merging tiles. From there:</p>
        <ol>
          <li>Set the contour interval for your drawing scale (see <A href="/guides/choosing-contour-interval">choosing a contour interval</A>) and generate the preview.</li>
          <li>Draw <A href="/solutions/elevation-profile-tool">elevation profiles</A> across the slope, and open the slope and aspect diagrams in Analysis.</li>
          <li>Export contours as DXF at their heights, the terrain as IFC, OBJ or STL, or the profile as CSV. The README in every download states the coordinates, the units and the elevation sources with their licences.</li>
        </ol>

        <h2 id="check">Checking what you receive</h2>
        <ul>
          <li><strong>Compare a few known points.</strong> A benchmark, a surveyed corner or the level of a road junction from an official map will show whether a model is off by centimetres or by metres.</li>
          <li><strong>Check the height datum.</strong> Heights above the ellipsoid (raw GNSS) and above the geoid (most maps) can differ by tens of metres depending on where you are. Global models are referred to a global geoid model and national data to the national height system, which usually differ by much less, but enough to matter when two sources meet in one drawing.</li>
          <li><strong>Check the coordinate system.</strong> A survey in the national grid and an export in UTM will not line up until one is transformed. Either ask for the survey in UTM, or bring both into a GIS and reproject (TOPOLUMA&apos;s <A href="/solutions/gis-site-analysis-tool">GIS layers</A> read files in a UTM zone, an EPSG code or a proj4 definition); TOPOLUMA exports in local metres or the site&apos;s UTM zone and states which in the README.</li>
          <li><strong>Check the date.</strong> A new road, a quarry or a levelled plot may not be in a model flown years ago.</li>
        </ul>

        <h2 id="summary">In short</h2>
        <p>For a first answer on any site, anywhere: a global or national elevation model, read as contours, sections and slope maps. For concept design: national lidar where it exists. For anything that will be built or submitted: a measured survey in the national coordinate and height system. Starting from open data saves the survey budget for the moment it is needed, and gives the surveyor a clear brief of what matters on the site.</p>
      </>
    ),
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
