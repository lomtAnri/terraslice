import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/site/prose";
import { MAX_AREA_KM2, MAX_SIDE_M, MIN_SIDE_M } from "@/lib/settings";
import { MAX_STAND_TREES } from "@/lib/geo/scene";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "User guide: from picking a site to CAD files",
  description: "How to pick an area, tune contours and layers, cut site sections, run sun and site analysis, draw a site plan, test massing, and import TOPOLUMA exports into AutoCAD, ArchiCAD, Revit, SketchUp, Rhino and Blender.",
  path: "/help",
});

export default function HelpPage() {
  return (
    <Prose title="User guide" intro="Everything you need to go from a place name to drawings in your CAD or BIM software.">
      <nav aria-label="On this page" className="rounded-xl border border-border bg-surface p-4 text-sm">
        <p className="font-medium">On this page</p>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          <li><a href="#area">1. Choose the area</a></li>
          <li><a href="#layers">2. Layers and contours</a></li>
          <li><a href="#sections">3. Site sections</a></li>
          <li><a href="#parcel">Parcel analysis</a></li>
          <li><a href="#sun">4. Sun study</a></li>
          <li><a href="#analysis">5. Site analysis</a></li>
          <li><a href="#plan">Site plan editor</a></li>
          <li><a href="#massing">Massing and feasibility</a></li>
          <li><a href="#export">6. Export</a></li>
          <li><a href="#cad">Importing into CAD and BIM</a></li>
          <li><a href="#print">3D printing</a></li>
        </ul>
      </nav>

      <h2 id="area">1. Choose the area</h2>
      <p>Open the <Link href="/studio">studio</Link> and search for an address, town or landmark. You can also paste coordinates as <code>41.7151, 44.8271</code>. TOPOLUMA places an 800 × 800 m square around the result.</p>
      <ul>
        <li><strong>Resize:</strong> drag the orange corner handles on the map, or type the width and height in the Area panel.</li>
        <li><strong>Move:</strong> drag the handle in the middle of the area.</li>
        <li><strong>Draw:</strong> choose <em>Draw on map</em>, then click and drag a rectangle.</li>
        <li><strong>Limits:</strong> each side can be {MIN_SIDE_M} m to {MAX_SIDE_M / 1000} km and the area up to {MAX_AREA_KM2} km². Large areas take longer to load, and generated trees are spaced wider so that at most {MAX_STAND_TREES.toLocaleString("en-US")} are placed.</li>
      </ul>
      <p>The area is a true rectangle in metres with north up. That makes it line up exactly with the local coordinate system of your exports.</p>

      <h2 id="layers">2. Layers and contours</h2>
      <p>Press <strong>Generate preview</strong>. TOPOLUMA downloads elevation for the area and the OpenStreetMap layers, then draws everything on the map. After that, changing a setting updates the preview instantly — nothing is downloaded again until you move the area.</p>
      <ul>
        <li><strong>Interval:</strong> a suggestion appears based on the relief of your site. Flat sites suit 0.5–1 m; hillsides 2–5 m; mountains 10 m or more.</li>
        <li><strong>Index lines:</strong> every fifth line by default, drawn heavier and labelled with its elevation.</li>
        <li><strong>Smoothing:</strong> removes the stair-step look of coarse elevation data. Use more smoothing on flat land.</li>
        <li><strong>Buildings:</strong> heights come from OpenStreetMap where they are tagged. Untagged buildings use the default height you set, and buildings with a number of levels use the height per level.</li>
        <li><strong>Building colours:</strong> the bar at the bottom of the map colours buildings by type, height, floors, footprint area or age, or as a black figure-ground. Click a colour in the legend to hide those buildings, click again to show them.</li>
        <li><strong>Correcting a building:</strong> click a building on the map (2D or 3D) to open its card. Change the category, the floors, the floor height or the total height (each keeps the others in step), or the year built. Changes are saved with the project and used everywhere: the 3D view, shadows, sun hours, diagrams and exports. A height you set replaces the building&apos;s mapped 3D parts with one block. <em>Back to the mapped values</em> undoes the change.</li>
      </ul>

      <h2 id="sections">3. Site sections</h2>
      <p>In the Sections tab choose <strong>Draw a section</strong>, click the start point and then the end point. The profile opens at the bottom of the map; hover it to read distance, elevation and slope.</p>
      <ul>
        <li><strong>Looking left or right</strong> decides which side of the line is shown in elevation.</li>
        <li><strong>Depth behind</strong> sets how far behind the cut buildings and trees are drawn. Choose <em>Cut only</em> for a pure terrain section.</li>
        <li><strong>Vertical scale</strong> exaggerates heights around a datum line, which is noted on the drawing.</li>
      </ul>

      <h2 id="parcel">Parcel analysis</h2>
      <p>The Parcel tab works out what fits on a plot. Draw the boundary on the map, clicking each corner and then the first corner again, or pick a closed shape from an imported DXF, KML or GeoJSON file.</p>
      <ul>
        <li><strong>Size and sides:</strong> area, perimeter and side lengths. With the preview generated, also the slope and the buildings already on the plot.</li>
        <li><strong>Front, side and rear:</strong> sides along a street are marked as the front automatically. Change any side by hand.</li>
        <li><strong>Setbacks:</strong> the distance to keep from each kind of side. What is left to build on is drawn in green on the map.</li>
        <li><strong>Edit the corners:</strong> press Edit corners, then drag a corner to move it, drag the dot in the middle of a side to add a corner, or double-click a corner to remove it. Undo goes back a step.</li>
        <li><strong>Planning rules:</strong> enter the coverage, floor area ratio, green share and height or floor limits from your permit. Choose the country to see them under the names used there (for example K-1, K-2 and K-3 in Georgia, or GRZ and GFZ in Germany).</li>
      </ul>
      <p>The results are a check of the numbers you enter, not a legal assessment.</p>

      <h2 id="sun">4. Sun study</h2>
      <p>The Sun tab shows the site as a solid model lit by the sun, with shadows from the terrain, buildings, trees and bridges. Times are in the site&apos;s own time zone.</p>
      <ul>
        <li><strong>Move the sun:</strong> drag the time slider, drag the sun along its path, or use the arrow keys. The solstices and equinoxes are one click away.</li>
        <li><strong>Show:</strong> choose which layers appear. Hidden buildings and trees cast no shadow.</li>
        <li><strong>Insolation sheet:</strong> one panel per date with the shadows and the day&apos;s sun path, as PDF, PNG, JPEG or SVG, from A4 to A1.</li>
      </ul>

      <h2 id="analysis">5. Site analysis</h2>
      <p>The Analysis tab draws diagrams of the site in a circle around its centre, with a legend, a north arrow, a scale bar and a faded ring of the surroundings. Set the radius in metres; the largest circle that fits inside the area is the limit.</p>
      <ul>
        <li><strong>Figure-ground, streets and green, building heights:</strong> straight from the OpenStreetMap layers. The heights diagram says how many buildings have a mapped height.</li>
        <li><strong>Walking distance:</strong> along streets and paths from the centre, in minute bands at the speed you choose.</li>
        <li><strong>Road noise:</strong> an estimate from road and rail classes, for a first idea only. It is not a measurement.</li>
        <li><strong>Shadows:</strong> building shadows on level ground at a date and time, with lighter shadows 3 hours before and after.</li>
        <li><strong>Sun hours:</strong> how many hours of direct sun each part of the ground gets on a date, or on average over the year or one half of it (the 21st of each month). Shadows come from the terrain of the loaded area, the buildings and, if you leave it on, tree crowns treated as solid (leaf-on). The note gives the average and the share of open ground with at least the hours you choose. It is a clear-sky figure: cloud is not counted, and hills beyond the loaded area cast no shadow.</li>
        <li><strong>3D sketch:</strong> the circle as a small site model, seen from the corner you choose.</li>
        <li><strong>Wind:</strong> a wind rose over the site plan. Each petal points to where the wind comes from, and its colours show how strong it is. It counts five years of hourly weather records (ERA5 reanalysis, from Open-Meteo), for the whole year or one season. The records describe the region, about 25 km across, not the wind between nearby buildings.</li>
        <li><strong>Land use, building use and age:</strong> from OpenStreetMap tags. The diagrams say how many buildings have a use or year mapped.</li>
        <li><strong>Elevation, slope and aspect:</strong> from the terrain model, with contours.</li>
        <li><strong>Site figures:</strong> coverage, estimated floor area and floor area ratio, green share and street length inside the frame.</li>
      </ul>
      <p>The frame can be a circle or a square. Download the diagram you see, or any set of diagrams on one sheet, as PDF, PNG, JPEG or SVG, on A4 to A1 paper.</p>
      <h3>Your own files and measuring</h3>
      <p>In the Layers tab, import a DXF (ASCII), GeoJSON, KML or KMZ file, or a shapefile: a survey, a cadastral plan or a site drawing. For a shapefile, choose the .shp together with its .dbf and .prj, or a .zip of them. The files are saved with the project.</p>
      <ul>
        <li><strong>Coordinate system:</strong> TOPOLUMA guesses it from the numbers and tells you why. Change it if needed: WGS 84, a UTM zone (Georgia is in zone 38N, EPSG:32638), an EPSG code, a proj4 string, or the local systems TOPOLUMA uses for exports. Built-in EPSG codes cover UTM on WGS 84, ETRS89 and NAD83, Australian MGA, Pulkovo 1942 Gauss-Krüger zones (for example 28408 for older Georgian surveys), Chinese CGCS2000 zones and national grids of the UK, France, Germany, Switzerland, the Netherlands, Belgium, Poland, Finland, Sweden, Greece, New Zealand and Korea. Their datum shifts are the registry defaults, good to about a metre (Pulkovo 1942: a few metres). For any other code, paste the proj4 definition or WKT from epsg.io. A shapefile&apos;s .prj that names a built-in EPSG code uses that code&apos;s definition.</li>
        <li><strong>Layers:</strong> switch each layer on or off and change its colour.</li>
        <li><strong>Set the area:</strong> frames the area around the file, ready to generate.</li>
        <li><strong>Measure:</strong> the Measure button on the map gives lengths, areas and perimeters.</li>
      </ul>

      <h2 id="plan">Site plan editor</h2>
      <p>The Plan tab is a drawing board in metres over your site: the generated buildings and streets, the parcel and your imported files are underneath, and your drawing goes on top in layers.</p>
      <ul>
        <li><strong>Draw:</strong> choose a tool on the left (or press V, H, L, P, G, R, C or T) and click. While drawing, type a length and press Enter: <code>12.5</code> goes 12.5 m towards the mouse, <code>12.5&lt;30</code> at 30° from east, <code>3,4</code> 3 m east and 4 m north. For a rectangle type its width and height, for a circle its radius. Hold Shift for 15° steps.</li>
        <li><strong>Snap:</strong> the cursor jumps to corners, midpoints, centres, edges or the grid; switch each on or off at the bottom right.</li>
        <li><strong>Edit:</strong> click to select, Shift-click to add, or drag a box. Drag to move, drag a corner to reshape, and use the panel to change colours, line weight, fill, rotation and size. Ctrl+Z undoes.</li>
        <li><strong>Import drawings:</strong> use the upload button above the plan or drop files on it. Pictures (PNG, JPEG, WEBP, TIFF, SVG) and PDF pages are placed as images to trace over; give the drawing scale (for a PDF exported at 1:500, say) or a width, or place it and calibrate it. DXF drawings become editable lines and shapes on their own layers; check the units (an Archicad or AutoCAD plan is usually in millimetres). DWG must be saved as DXF first.</li>
        <li><strong>Drawings in map coordinates:</strong> a DXF in UTM (such as the cadastral <code>…_UTM38.dxf</code> files from the Public Registry) or in longitude/latitude is placed exactly where it is on the ground. The zone comes from the file name or from where the map is; check it in the import window, which says where the drawing lands. If it is outside the site area, the area can move to it; a parcel on a layer such as NAKVETI can become the site&apos;s parcel. Text written in AcadNusx comes in as Georgian.</li>
        <li><strong>Calibrate:</strong> select the drawing, choose Calibrate, click two points whose real distance you know (the ends of a dimension line), type the distance in metres and press Enter. <strong>Align</strong> moves, turns and scales the drawing so that points on it land on points of the site (parcel corners): click a point on the drawing, then where it belongs, two pairs or more, then Enter. With more than two pairs the remaining error is shown.</li>
        <li><strong>Dimensions (D):</strong> click two points, then where the dimension line goes, or type how far off it stands. The value is the measured length in metres and follows edits; write your own text in the panel if needed. Drag the middle handle to move the line.</li>
        <li><strong>Roads (A):</strong> click along the centre line; width, surface and centre line are set above the drawing or in the panel. <strong>Parking (K)</strong> rows can be at 90°, 60°, 45° or parallel, with accessible bays (with their access aisle and sign) at the start.</li>
        <li><strong>Symbols (Y):</strong> cars, benches, street lights, bins, bike stands, shrubs, hedges and people, drawn to scale; turn and scale them in the panel. <strong>Hatches</strong> (lines, cross-hatch, brick, dots, grass) go on any closed shape from the panel.</li>
        <li><strong>Buildings</strong> take a name or number and floors (3 m each), shown at their centre. <strong>Position and size</strong> are typed in the panel. Snaps include intersections and perpendiculars. Ctrl+G groups, Ctrl+Shift+G ungroups, Ctrl+X cuts.</li>
        <li><strong>Measure (M):</strong> click points to read distances; Enter closes the shape and shows its area. Nothing is drawn.</li>
        <li><strong>Rotate (O):</strong> works as in AutoCAD. Select the shapes (or click one with the tool), click the base point (it snaps, for example to a corner), then turn with the mouse; Shift keeps 15° steps. You can also type an angle, such as <code>30</code> or <code>-15</code>, and press Enter. A click finishes, Esc cancels.</li>
        <li><strong>Layers:</strong> new drawings go on the highlighted layer. Lock a layer to keep it from being picked, hide it, or change its colour and opacity.</li>
        <li><strong>Your files:</strong> Edit in the plan copies an imported drawing into editable layers. The original file stays as it was.</li>
        <li><strong>Site elements:</strong> Building (B) draws a footprint with a height and roof, Tree (E) plants a tree, Row of trees (W) plants them along a line at a set spacing, Parking row (K) lays bays along a kerb. Their sizes are in the bar above the drawing. Any closed shape can become a building or grass, paving, water and other ground finishes in the panel.</li>
        <li><strong>Presentation:</strong> switch the view to Presentation to see the plan with textures, trees, roofs and shadows. Choose where the light comes from, how high the sun is, and the colour and brightness in the panel.</li>
        <li><strong>Clear the surroundings (X):</strong> drag a box over generated trees or buildings you do not want, or click one tree to remove just that one. Choose in the bar above whether the eraser takes trees, buildings or both. The cleared area is a shape on the Landscape layer: select it to change what it removes, delete it or press Ctrl+Z to bring everything back.</li>
        <li><strong>Download:</strong> pick the paper (A4 to A0), the scale and the format. In the Drawing view, PDF and SVG are vector: lines stay sharp at any zoom, text can be selected and the SVG keeps one layer per category, ready for Illustrator or Inkscape. The Presentation view is an image; choose its quality (Draft 96, Standard 150, High 300 or Ultra 600 dpi). The panel warns if the drawing does not fit at the chosen scale and offers a scale or paper that fits. Under “On the sheet” you can leave out buildings, contours, layers and more. The title strip shows the title, site, scale, date, an optional drawing number and the coordinates of the plan origin.</li>
      </ul>

      <h2 id="massing">Massing and feasibility</h2>
      <p>The Massing tab, between Plan and Export, tests how much fits on the site. A Plan/3D switch shows the plan editor or the map in 3D with the volumes extruded on the terrain. It works in six steps.</p>
      <ul>
        <li><strong>Site:</strong> the parcel and the planning rules from the Parcel tab (height, storeys, floor area ratio, coverage, green area, setbacks) plus building separation, the largest footprint, density, parking and zones you draw yourself: no-build, protected, or with their own height limit.</li>
        <li><strong>Massing:</strong> draw volumes with the plan editor&apos;s Building tool, or pick one of eight typologies (point tower with podium, lamella, perimeter block, urban block, row houses, detached villa, generic residential, generic mixed use). Each volume has a use, floors, floor-to-floor height, base height for stacking, a flat or hipped roof and a lock. In 3D, push or pull a selected volume (it snaps to whole floors) or stack a new one on top. A typology rebuilds where it stands when you change its parameters and keeps your edits.</li>
        <li><strong>Feasibility:</strong> gross and net floor area, footprint, volume, buildings, floor area ratio, coverage, open space, drawn green, dwellings, density, parking required and provided, heights and storeys, and the residential and non-residential split. Every figure is an estimate from the volumes and the assumptions you can edit; the formulas are shown. Rules that fail are listed and the volumes that break them are coloured in 3D.</li>
        <li><strong>Scenarios:</strong> up to 12 options for the same site; switch, duplicate, rename or delete them and compare their figures side by side.</li>
        <li><strong>Presentation:</strong> a 3D render of the massing on the site, by use or as a white model, with sun shadows for a date and time, a title, north arrow and key figures, as PNG up to 4K or A3 at 300 dpi.</li>
        <li><strong>Export:</strong> an XLSX workbook whose totals are live formulas, a PDF report, a Rhino .3dm with a layer per use, and GeoJSON. The massing is also added on its own layer to the site&apos;s DXF, OBJ, STL and IFC exports. Signed in, with the project saved, you can make a read-only 3D link to share; it is never indexed and you can revoke it at any time.</li>
      </ul>

      <h2 id="export">6. Export</h2>
      <p>Choose any combination of formats. A single format downloads directly; several download as one ZIP with a <code>README.txt</code> describing coordinates, units, sources and licences.</p>
      <table>
        <thead><tr><th>Coordinate option</th><th>Use it when</th></tr></thead>
        <tbody>
          <tr><td>Local · SW</td><td>You model in CAD and want small, positive numbers. The south-west corner of the area is 0,0.</td></tr>
          <tr><td>Local · centre</td><td>You want the middle of the site at 0,0, for example to place a building model.</td></tr>
          <tr><td>UTM</td><td>The drawing must line up with surveys, cadastral data or GIS. Coordinates are in the UTM zone of the site (WGS 84).</td></tr>
        </tbody>
      </table>
      <p>PDF and SVG plans are drawn at a true scale. Pick <em>Fit to sheet</em> to get the largest standard scale that fits, or choose a scale — the panel tells you if it does not fit the paper.</p>

      <h2 id="cad">Importing into CAD and BIM</h2>
      <h3>AutoCAD, BricsCAD, Vectorworks</h3>
      <p>Open the DXF directly. Units are metres. Contours sit at their real elevation, so commands that use Z (such as creating a TIN surface in Civil 3D) work straight away. Layers are named <code>CONTOUR_MINOR</code>, <code>CONTOUR_INDEX</code>, <code>BUILDINGS</code>, <code>ROADS_MAJOR</code> and so on.</p>
      <h3>ArchiCAD</h3>
      <p>Use <em>File → Interoperability → Merge</em> with the 2D DXF and choose metres. For a 3D site, use the IFC file — the terrain arrives as a mesh and buildings as context masses — or build a Mesh from the contours. </p>
      <h3>Revit</h3>
      <p>Insert the DXF with <em>Insert → Import CAD</em> (units: metres, positioning: origin to origin). To create a toposolid or toposurface, pick the imported contours as the source. The IFC file links with <em>Insert → Link IFC</em> and keeps its georeference.</p>
      <h3>SketchUp, Rhino, Blender</h3>
      <p>Use OBJ (Z-up for Rhino and SketchUp, Y-up for Blender) or the 3D DXF. Rhino also opens the 2D DXF with contours at their elevations.</p>
      <h3>QGIS</h3>
      <p>Drag the GeoJSON into QGIS. Everything is in WGS 84 with an <code>elevation</code> attribute on contours and <code>height_m</code> on buildings.</p>

      <h2 id="print">3D printing</h2>
      <p>The STL is a closed, watertight solid: the terrain surface, side walls and a flat base, plus each building as its own closed shell. Set <em>Print size</em> to the longest side you want in millimetres and add vertical exaggeration if the site is flat. Slicers such as PrusaSlicer, Cura and Bambu Studio merge the shells automatically.</p>
    </Prose>
  );
}
