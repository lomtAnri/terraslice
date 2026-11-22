/**
 * Landing pages for what people search for. Each page states what TOPOLUMA actually does for
 * that task, its limits, and how to do it, so the pages are useful on their own and do not repeat
 * each other. No invented numbers or testimonials.
 */

/** Groups on the /solutions hub, in the order a project meets them. */
export type SolutionCluster = "contours" | "terrain" | "analysis" | "design" | "export";

export const CLUSTERS: { id: SolutionCluster; title: string; intro: string }[] = [
  { id: "contours", title: "Contours and topographic maps", intro: "Contour lines and to-scale maps of any area, for drawings, fieldwork and graphics." },
  { id: "terrain", title: "Terrain and 3D", intro: "Read how the ground falls, cut profiles through it and take it into 3D." },
  { id: "analysis", title: "Site analysis", intro: "The context, climate and GIS layers of a site, drawn as diagrams for a board or a report." },
  { id: "design", title: "Site plans, massing and feasibility", intro: "Draw the proposal over the real site and test how much fits." },
  { id: "export", title: "CAD, BIM and GIS export", intro: "The site in the file your software expects, in metres and with its coordinates stated." },
];

export interface Solution {
  slug: string;
  /** H1 and the search intent */
  title: string;
  /** the browser title when it should differ from the H1 (the " · TOPOLUMA" suffix is added) */
  seoTitle?: string;
  /** group on the /solutions hub */
  cluster: SolutionCluster;
  description: string;
  intro: string;
  points: [string, string][];
  steps: string[];
  limits: string;
  /** where in the guide the details are */
  guide: string;
  /** closest other pages (slugs), linked under "Related"; falls back to the first others */
  related?: string[];
  /** a real screenshot of the studio doing this task */
  image?: SolutionImage;
  /** who uses it and for what */
  useCases?: [string, string][];
  /** questions people ask about this task; also published as FAQPage */
  faq?: { q: string; a: string }[];
  /** guides that go deeper into this task (slugs) */
  guides?: string[];
}

export interface SolutionImage {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption: string;
}

/** Real screenshots of the studio (Matterhorn area). Map data credit kept in every caption that shows map data. */
const IMG = {
  contours: {
    src: "/images/solutions/contour-lines-settings-studio.webp", width: 800, height: 756,
    alt: "TOPOLUMA studio with the contour settings open (20 m interval, index line every 5th line, light smoothing, elevation labels) over a contour map of the Matterhorn",
    caption: "Contour settings in the studio, with the lines traced over the Matterhorn. Map data © OpenStreetMap contributors.",
  },
  section: {
    src: "/images/solutions/terrain-section-profile.webp", width: 800, height: 756,
    alt: "A terrain section A–A′ drawn across the Matterhorn in TOPOLUMA, showing the ground profile from about 2,850 m to 4,475 m with DXF, PDF, SVG and CSV export buttons",
    caption: "A section through the terrain, drawn on the map and exported as DXF, PDF, SVG or CSV. Map data © OpenStreetMap contributors.",
  },
  analysis: {
    src: "/images/solutions/site-analysis-elevation-diagram.webp", width: 800, height: 756,
    alt: "The Analysis panel listing site diagrams (figure-ground, land use, building heights, walking distance, road noise, shadows, sun hours, wind, elevation, slope, aspect) next to a preview of an A3 elevation diagram sheet",
    caption: "Site analysis diagrams and the preview of an A3 sheet with legend, north arrow and scale bar.",
  },
  plan: {
    src: "/images/solutions/cad-site-plan-editor.webp", width: 800, height: 756,
    alt: "The TOPOLUMA site plan editor with drawing tools, layers for proposed buildings, roads and landscape, and snapping to corners, midpoints, intersections and edges",
    caption: "The site plan editor, drawing in metres over the generated site. Map data © OpenStreetMap contributors.",
  },
  export: {
    src: "/images/solutions/export-dxf-ifc-stl-formats.webp", width: 800, height: 756,
    alt: "The TOPOLUMA Export panel with DXF 2D, DXF 3D, SVG, PDF, STL, OBJ, IFC 4 and GeoJSON formats, coordinates set to local south-west, local centre or UTM 32N, and an A3 sheet",
    caption: "The Export panel: formats, coordinates and sheet. Several formats download together as a ZIP with a README. Map data © OpenStreetMap contributors.",
  },
  layersImport: {
    src: "/images/solutions/contour-lines-settings-studio.webp", width: 800, height: 756,
    alt: "The Layers panel in the TOPOLUMA studio: the Your files section for importing DXF, GeoJSON, KML, KMZ or shapefiles, above the terrain and contour settings, next to the map of the Matterhorn area",
    caption: "The Layers panel: import your own DXF, GeoJSON, KML, KMZ or shapefile under Your files; the terrain and contour settings follow below. Map data © OpenStreetMap contributors.",
  },
  terrain3d: {
    src: "/images/solutions/3d-terrain-matterhorn.webp", width: 620, height: 760,
    alt: "The Matterhorn as 3D terrain in the TOPOLUMA studio, with Sentinel-2 satellite imagery draped over the elevation model",
    caption: "The 3D view in the studio. Imagery: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0).",
  },
} satisfies Record<string, SolutionImage>;

/**
 * The deeper part of the pages people search for most: who it is for, the questions they ask and a
 * screenshot. Every answer describes the product as built (settings.ts, export/*, the help page).
 */
const DETAILS: Record<string, Pick<Solution, "image" | "useCases" | "faq" | "guides">> = {
  "contour-line-generator": {
    image: IMG.contours,
    guides: ["export-contour-lines-to-dxf", "choosing-contour-interval", "dem-to-dxf-contours"],
    useCases: [
      ["Architects", "A contour base for site plans, sections and massing studies while the survey is still on its way."],
      ["Landscape designers", "See how a garden, park or slope falls before planning paths, terraces and planting."],
      ["Engineers and planners", "Contours for feasibility studies and route options, ahead of a survey."],
      ["Students", "Contours for a studio project site anywhere in the world, without installing GIS software."],
    ],
    faq: [
      { q: "How accurate are the contour lines?", a: "As accurate as the elevation model under them. In most of the world that is Copernicus GLO-30, a 30 m surface model, so errors of several metres are possible in steep or wooded terrain. Where an open national model exists, the source is much finer, down to about 1 m. Use the lines for design and context, and survey the plot before detailed design." },
      { q: "Which contour interval should I choose?", a: "Start from the interval the studio suggests for the relief of your area, then check it against the drawing scale: lines closer than about 1 mm on paper start to merge. On 30 m data a very fine interval adds lines but not detail, because the extra lines are interpolated." },
      { q: "Do the contours keep their elevation in AutoCAD and Civil 3D?", a: "Yes. In the DXF every contour is a polyline with its elevation as Z, on the CONTOUR_MINOR or CONTOUR_INDEX layer, so Civil 3D can build a surface from them. Labels are on CONTOUR_LABELS, so you can switch them off." },
      { q: "Can I use the contours in QGIS or ArcGIS?", a: "Export GeoJSON in WGS 84. Every line carries its elevation as a property, so it can be styled or labelled by height straight away." },
      { q: "How large an area can I draw?", a: "Up to 150 km². A smaller area gives a faster preview and a lighter file, so draw only what the drawing needs." },
    ],
  },
  "3d-terrain-generator": {
    image: IMG.terrain3d,
    guides: ["3d-print-terrain-model-stl", "free-dem-elevation-data-sources", "terrain-ifc-revit-archicad"],
    useCases: [
      ["Site models", "A physical model of the site for a review or a competition, printed from STL."],
      ["Renders and animations", "Real terrain under a design in Blender, Rhino or SketchUp, from OBJ with buildings and trees as separate objects."],
      ["BIM context", "The ground and surrounding masses in Revit or ArchiCAD from a georeferenced IFC 4."],
      ["Teaching and outreach", "A real mountain, valley or coastline in 3D for a class, a talk or a poster."],
    ],
    faq: [
      { q: "Where does the 3D terrain come from?", a: "From Mapterhorn, an open terrain tile set: Copernicus GLO-30 (about 30 m) everywhere on land, and open national elevation models, down to about 1 m, where they exist. The data page lists what is used where." },
      { q: "Can I 3D print the terrain?", a: "Yes. STL is exported as a watertight solid with a base below the lowest point, and you can set the printed size of the longest side in millimetres (20 to 2,000 mm). The 3D printing guide covers exaggeration, base and slicer settings." },
      { q: "Which format should I use for Blender, Rhino or SketchUp?", a: "OBJ, in metres, with terrain, buildings and trees as named objects. Choose Z-up for CAD programs and Rhino, Y-up for Blender, 3ds Max and Unity." },
      { q: "What does vertical exaggeration do?", a: "It multiplies the heights in the exported model by 1× to 5×, which makes gentle relief readable in a print or a render. Keep it at 1× for anything you measure, and for BIM." },
      { q: "Are buildings included?", a: "If the Buildings layer is on, OpenStreetMap footprints are extruded to their mapped height or number of levels, or to the default height you set for untagged buildings." },
    ],
  },
  "topographic-map-generator": {
    image: IMG.export,
    guides: ["choosing-contour-interval", "export-contour-lines-to-dxf"],
    useCases: [
      ["Site and location plans", "A to-scale base for planning drawings and design boards."],
      ["Fieldwork and hiking", "A printable contour map of an area, at the scale and paper size you choose."],
      ["Graphic work", "A vector map to restyle in Illustrator, Inkscape or Affinity Designer from SVG."],
    ],
    faq: [
      { q: "Which scales and paper sizes can I print?", a: "Any scale from 1:50 to 1:200,000 on A4 to A0, portrait or landscape. The Export panel tells you whether the area fits the sheet at that scale, or you can choose Fit to sheet." },
      { q: "Is the map vector or an image?", a: "PDF and SVG are vector drawings, so lines stay sharp at any zoom and the SVG can be restyled in a vector editor. The same map is also available as DXF for CAD." },
      { q: "Does the map show contour labels?", a: "Yes, elevation labels can run along the index contours. You choose the interval, how often an index line appears and how much smoothing is applied." },
      { q: "Is it an official topographic map?", a: "No. It is drawn from OpenStreetMap and open elevation models, so it is as complete as those sources. Where accuracy matters, check it against your national mapping agency's maps." },
    ],
  },
  "cad-terrain-export": {
    image: IMG.export,
    guides: ["terrain-ifc-revit-archicad", "export-contour-lines-to-dxf", "dem-to-dxf-contours"],
    useCases: [
      ["Design base in CAD", "Contours at their heights in AutoCAD, BricsCAD or Vectorworks to draw the scheme over."],
      ["Surfaces in Civil 3D", "A TIN surface built from the contour polylines for early grading studies."],
      ["BIM site", "A toposolid or mesh in Revit or ArchiCAD, from IFC 4 or from DXF contours."],
    ],
    faq: [
      { q: "How do I get the terrain into Revit?", a: "Either link the IFC 4 file (terrain mesh and context buildings, already placed), or import the DXF in metres, origin to origin, and create a Toposolid from the contours (Revit 2024 and later) or a Toposurface in earlier versions. The Revit and ArchiCAD guide walks through both." },
      { q: "Should I export in local coordinates or UTM?", a: "Local coordinates (from the south-west corner or the centre) keep numbers small, which CAD programs handle best. Choose UTM when the drawing must line up with a survey or GIS data in the same zone; the README states the zone and its EPSG code." },
      { q: "Why is the DXF written as R12?", a: "R12 is the most widely readable DXF version, so it opens in almost every CAD, BIM and GIS program. The trade-off is that it has no hatches or dimension objects." },
      { q: "Can the exported terrain replace a survey?", a: "No. It is built from open elevation models, about 30 m in most of the world. It is a reliable base for context and early design, but levels you build to need a survey." },
    ],
  },
  "dxf-site-plan-export": {
    image: IMG.export,
    guides: ["export-contour-lines-to-dxf", "terrain-ifc-revit-archicad"],
    useCases: [
      ["Starting a project", "The surroundings of a new site in CAD in minutes, instead of tracing a map."],
      ["Competitions", "A consistent context drawing for anywhere in the world, on layers you can restyle."],
      ["Checking a survey", "Context around a surveyed plot, placed in UTM so the two line up."],
    ],
    faq: [
      { q: "Which layers are in the DXF?", a: "CONTOUR_MINOR, CONTOUR_INDEX and CONTOUR_LABELS for the terrain; BUILDINGS, ROADS_MAJOR, ROADS_MINOR, PATHS and RAILWAYS; WATER and WATERWAYS; VEGETATION and TREES; plus AREA_BOUNDARY and ATTRIBUTION. Map layers you turn off in the studio are left out of the drawing." },
      { q: "Which programs open it?", a: "The file is DXF R12, which AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks, Rhino, SketchUp Pro and QGIS all read." },
      { q: "What units does it use?", a: "Metres. If your template is in millimetres, insert it with the units set to metres or scale it by 1,000." },
      { q: "Can I get the buildings in 3D too?", a: "Yes: tick DXF 3D for 3D faces of the terrain and buildings, or IFC 4 for BIM. Both can download in the same ZIP as the 2D plan." },
    ],
  },
  "3d-terrain-model-export": {
    image: IMG.terrain3d,
    guides: ["3d-print-terrain-model-stl", "terrain-ifc-revit-archicad"],
    useCases: [
      ["3D printing", "A watertight STL scaled to the size of your printer bed."],
      ["Modelling and rendering", "OBJ in Rhino, SketchUp, Blender or 3ds Max as the ground under a design."],
      ["BIM", "IFC 4 terrain and buildings with a map conversion to UTM."],
    ],
    faq: [
      { q: "What is the difference between the STL and the OBJ?", a: "STL is one closed solid with a base, made for printing; it can be scaled so the longest side has a size in millimetres. OBJ keeps terrain, buildings and trees as separate named objects in metres, made for modelling and rendering." },
      { q: "Is the vertical exaggeration applied to every format?", a: "It is applied to STL, OBJ, DXF 3D, SketchUp DAE and glTF GLB. IFC, Rhino 3DM, the Revit points, LandXML, DEM and XYZ are always at true height, because design and survey software should not get an exaggerated ground." },
      { q: "How detailed is the terrain mesh?", a: "You choose a mesh resolution from 2 m to 50 m. For large areas the mesh is coarsened automatically so the file stays workable, and a mesh finer than the source data (about 30 m in most places) gives a smoother surface, not more detail." },
      { q: "Can I export only the terrain?", a: "Yes. Turn off buildings and trees in Layers and keep the 3D terrain surface on. Turn the terrain off instead to export only buildings and trees." },
    ],
  },
  "terrain-analysis-software": {
    image: IMG.section,
    guides: ["topographic-data-for-a-site", "free-dem-elevation-data-sources", "dem-to-dxf-contours"],
    useCases: [
      ["Site selection", "Compare how steep and how exposed several candidate sites are before visiting them."],
      ["Early design", "Find where a building needs a stepped section and where paths can stay gentle."],
      ["Reports and boards", "Elevation, slope and aspect diagrams with a legend and scale for a feasibility report."],
    ],
    faq: [
      { q: "Which terrain diagrams are available?", a: "Elevation bands with contours, slope and aspect, in the Analysis tab, on sheets from A4 to A1. Sections are drawn on the map and export as DXF, PDF, SVG or CSV." },
      { q: "What does a section show?", a: "The ground profile along the line you draw, with optional vertical exaggeration. Buildings on the line are drawn cut, and buildings and trees behind it are drawn in elevation, to the depth you choose." },
      { q: "Is the elevation a bare-earth model?", a: "Not everywhere. Copernicus GLO-30, used in most of the world, is a surface model, so in dense forest or cities the ground can read several metres high. Many national lidar models are bare earth." },
      { q: "Can I use it instead of a topographic survey?", a: "No. It shows the shape of the land, which is what early decisions need, but it cannot show retaining walls, kerbs or small earthworks, and its vertical error can be several metres." },
    ],
  },
  "architectural-site-analysis-software": {
    image: IMG.analysis,
    guides: ["topographic-data-for-a-site", "choosing-contour-interval"],
    useCases: [
      ["Design studios", "The standard analysis diagrams for a student project, ready to lay out on a board."],
      ["Competitions and feasibility", "Context, climate and terrain diagrams for a site you have not visited yet."],
      ["Planning applications", "A consistent set of context diagrams with legends and scale bars."],
    ],
    faq: [
      { q: "Which diagrams can I make?", a: "Figure-ground, streets and green space, land use, building heights, building use and age, walking distance, modelled road noise, shadows, sun hours, wind, elevation, slope and aspect, and a 3D sketch of the site." },
      { q: "Where does the wind data come from?", a: "From ERA5 reanalysis (Copernicus Climate Change Service) through Open-Meteo: hourly wind 10 m above ground, summarised into wind roses." },
      { q: "How reliable are building heights and uses?", a: "They come from OpenStreetMap, which maps heights and uses for some buildings and not others. Each diagram states how many buildings have the value mapped, and you set the height used for the rest." },
      { q: "Can I add my own parcel or survey?", a: "Yes. Import a DXF, GeoJSON or KML in Layers and it is drawn over the diagrams in its own colours." },
    ],
  },
  "cad-site-plan-generator": {
    image: IMG.plan,
    guides: ["export-contour-lines-to-dxf", "topographic-data-for-a-site"],
    useCases: [
      ["Feasibility sketches", "A first layout of buildings, access and parking over the real plot and its neighbours, at a true scale."],
      ["Planning drawings", "A site or location plan with a title block, north arrow and scale bar, on A4 to A0."],
      ["Competition boards", "A presentation plan with textures, tree canopies and soft shadows, without a trip through Photoshop."],
      ["Student projects", "A to-scale site plan for a studio brief anywhere in the world, without a CAD licence."],
    ],
    faq: [
      { q: "Can I export the site plan to AutoCAD?", a: "Yes. Choose DXF as the plan format and the drawing is written in real-world metres, in UTM eastings and northings when the plan sits on the map, with one CAD layer per plan layer. Sheets, fills and pictures stay in the PDF, SVG and image formats." },
      { q: "How precise is the drawing?", a: "As precise as the numbers you type: lengths and angles (12.5<30), relative points (3,4), 15° steps with Shift, and snapping to corners, midpoints, edges, intersections and the grid. The surroundings it is drawn over are as accurate as OpenStreetMap and the elevation model." },
      { q: "Can I add dimensions and text?", a: "Yes. The Dimension tool places aligned dimensions that you can move off the line, and the Text tool adds labels. Both are exported with the drawing." },
      { q: "Can I draw over my own survey or cadastral plan?", a: "Import it as DXF, GeoJSON, KML, KMZ or shapefile in Layers, then copy it into editable plan layers. If the file has no coordinates, the Calibrate and Align tools place it from two points and a known distance." },
      { q: "What is the difference between the drawing and the presentation view?", a: "The drawing view is a vector sheet with selectable text. The presentation view renders the same plan with ground textures, lit tree canopies, shaded roofs and shadows from a sun you choose, and is exported as an image inside the sheet." },
    ],
  },
  "gis-site-analysis-tool": {
    image: IMG.layersImport,
    guides: ["topographic-data-for-a-site", "free-dem-elevation-data-sources", "dem-to-dxf-contours"],
    useCases: [
      ["Architects without a GIS seat", "Bring the cadastral plan, a survey and open map data together around a site without installing or learning QGIS."],
      ["Landscape designers", "Tree cover, water, slope and land use for a planting or drainage concept."],
      ["Planners", "A quick context check of several sites before the detailed GIS work starts."],
    ],
    faq: [
      { q: "Which files can I import?", a: "DXF (ASCII), GeoJSON, KML, KMZ and shapefiles, either the .shp with its .dbf and .prj chosen together or a .zip that contains them, up to 80 MB per file." },
      { q: "How is the coordinate system of an imported file found?", a: "TOPOLUMA reads it from the file where it can (GeoJSON is WGS 84, a shapefile has its .prj) and otherwise asks. You can choose WGS 84, a UTM zone, an EPSG code, or paste a proj4 definition or the WKT from a .prj file." },
      { q: "Does it replace QGIS or ArcGIS?", a: "No. It covers the site layers and diagrams designers need most often, with the coordinate systems handled for you. Attribute editing, raster analysis and custom output projections stay in a full GIS, and the GeoJSON export takes the work there." },
      { q: "Which open data is included?", a: "OpenStreetMap buildings, roads, paths, railways, water and vegetation; tree cover from ESA WorldCover 10 m; and terrain from Mapterhorn, which combines Copernicus GLO-30 with open national elevation models. The data sources page lists the licences." },
    ],
  },
  "sun-path-analysis-tool": {
    guides: ["topographic-data-for-a-site"],
    useCases: [
      ["Orientation and layout", "Where the low winter sun comes from, and which part of the plot keeps it, before the building is placed."],
      ["Gardens and outdoor space", "Which terraces, play areas and planting beds get morning or evening sun."],
      ["Planning and neighbours", "An insolation sheet for the solstices and equinoxes to discuss overshadowing early."],
    ],
    faq: [
      { q: "Which dates does the insolation sheet show?", a: "This year's solstices and equinoxes by default, or up to four dates of your choice. Each date gets one panel with the model, the horizon ring and the day's sun path from sunrise to sunset." },
      { q: "Are the times local to the site?", a: "Yes. Sunrise, sunset and clock times are worked out in the site's own time zone, so a site in Tokyo shows Tokyo time whichever time zone you work in. Shadows on the sheet are drawn at solar noon or at a clock time you set." },
      { q: "Does the terrain cast shadows?", a: "Yes. Hills and valleys shade the site in the 3D sun study along with buildings, trees and bridges, which matters on slopes and in deep valleys." },
      { q: "What happens near the poles?", a: "Dates with no sunrise or with the midnight sun are recognised and labelled, instead of showing a sunrise and sunset that do not happen." },
    ],
  },
  "architectural-shadow-analysis": {
    guides: ["topographic-data-for-a-site"],
    useCases: [
      ["Overshadowing checks", "How far neighbouring buildings and trees shade a plot through the day, and at the winter solstice in particular."],
      ["Outdoor space", "Which parts of a courtyard, garden or square keep direct sun, as hours of sun on the ground."],
      ["Design options", "Proposed buildings drawn in the plan editor shading the site in the presentation view, for a first comparison."],
    ],
    faq: [
      { q: "What does the shadow diagram show?", a: "Shadows on level ground at the time you choose, with lighter shadows 3 hours before and after, so one plan shows how shade moves through the day." },
      { q: "How are hours of direct sun calculated?", a: "For a chosen day, or averaged over the year, the sun is traced across the sky and points across the open ground count the hours it is not shaded by terrain, buildings or trees. The figures assume a clear sky, so they show the potential, not the weather." },
      { q: "How reliable are the shadows of individual buildings?", a: "They depend on mapped heights. Where OpenStreetMap has a height or a number of levels, that is used; elsewhere the default height you set. The building heights diagram states how many buildings near the centre have one mapped, so you can judge the shadows before relying on them." },
      { q: "Can I check a proposal, not only the existing site?", a: "Buildings you draw in the site plan editor cast shadows in its presentation view from a sun you choose, and massing volumes cast sun shadows in the 3D presentation render for a date and time. The Sun tab's insolation sheets show the existing site for now." },
    ],
  },
  "elevation-profile-tool": {
    image: {
      src: "/images/solutions/terrain-section-profile.webp", width: 800, height: 756,
      alt: "An elevation profile A–A′ cut across the Matterhorn in the TOPOLUMA studio, rising from about 2,850 m to 4,475 m, with DXF, PDF, SVG and CSV export buttons for the section",
      caption: "An elevation profile drawn on the map, with its exports: DXF, PDF, SVG or a CSV of the samples. Map data © OpenStreetMap contributors.",
    },
    guides: ["topographic-data-for-a-site", "free-dem-elevation-data-sources", "choosing-contour-interval"],
    useCases: [
      ["Building on a slope", "A section through the plot to see the fall under the footprint and where a stepped section or a retaining wall is needed."],
      ["Paths, ramps and roads", "The gradient along a route, read point by point, before the alignment is designed."],
      ["Drawings and reports", "A to-scale site section with the neighbours behind it for a design board or a feasibility report."],
      ["Spreadsheets and scripts", "The profile as a CSV of distance and elevation for Excel, Grasshopper or Python."],
    ],
    faq: [
      { q: "What is in the CSV?", a: "One row per sample along the line: the distance from the start in metres, the elevation, the x and y in the export coordinates, and the longitude and latitude. The samples are spaced at half the resolution of the elevation data or finer." },
      { q: "How many profiles can I draw?", a: "Up to 12 per project. Each keeps its own name, viewing side, depth and exaggeration, and can be shown, renamed or deleted on its own." },
      { q: "Can I read the slope along the line?", a: "Yes. Hover the profile in the studio to read the distance, the elevation and the slope in per cent at that point." },
      { q: "Why does vertical exaggeration help?", a: "On gently sloping ground a true-scale section looks flat. Exaggerating the heights 2× to 10× makes the shape readable; the datum and the height scale stay honest, so the drawing says how much it is exaggerated." },
      { q: "How accurate is the profile?", a: "It follows the elevation model: about 30 m (Copernicus GLO-30) in most of the world and finer where an open national model exists. A profile over a 30 m model shows the shape of a hillside, not a kerb or a retaining wall, so it is a base for early design, not a survey." },
    ],
  },
  "massing-feasibility-study-tool": {
    guides: ["topographic-data-for-a-site"],
    useCases: [
      ["Architects at the bid stage", "A first answer to how much fits on a plot, with the floor area, coverage and height checked against the rules, before a fee is agreed."],
      ["Developers and land buyers", "Several options for the same site side by side, with dwellings, parking and density, to decide whether a plot is worth pursuing."],
      ["Planners and students", "Test what a planning rule allows on a real plot, in 3D and in figures, and explain it with a shared view."],
    ],
    faq: [
      { q: "How is the floor area ratio (FAR) calculated?", a: "Gross floor area divided by the parcel area. Gross floor area is the sum of every floor of every volume inside the parcel; stacked volumes are counted floor by floor, overlapping volumes are flagged because they would be counted twice, and structured parking can be left out where your rules exclude it. The formulas are shown in the app." },
      { q: "Which planning rules can it check?", a: "Height and storey limits, floor area ratio, site coverage, green area, setbacks and the buildable area, building separation, the largest footprint, density in dwellings per hectare, parking, and zones you draw yourself (no-build, protected or with their own height limit). Volumes that break a rule are coloured in 3D and listed." },
      { q: "Are the planning rules filled in automatically?", a: "No. You enter the values from your zoning plan or permit, under the names used in your country where they are known (FAR in the US, GRZ and GFZ in Germany, K-1 and K-2 in Georgia). TOPOLUMA does not read local planning regulations, so check the values with the planning authority." },
      { q: "Which typologies can it generate?", a: "Point tower (with an optional podium), lamella, perimeter block, urban block, row houses, detached villa, and generic residential and mixed-use blocks. Each rebuilds where it stands when you change a parameter, keeps your own edits, and can be turned into custom buildings." },
      { q: "What can I export?", a: "An XLSX workbook whose totals are live formulas, a PDF report with the plan, figures, rules, scenario comparison and assumptions, a Rhino .3dm with a layer per use, and GeoJSON. The massing also appears on its own layer in the site's DXF, OBJ, STL and IFC exports." },
      { q: "Is it a substitute for an architect or a planning check?", a: "No. The figures are estimates from the volumes and the assumptions you set (floor-to-floor heights, net-to-gross, dwelling sizes, parking ratios). They show what a site can roughly hold, which is what early decisions need, not what a permit will allow." },
    ],
  },
};

const BASE: Solution[] = [
  {
    slug: "architectural-site-analysis-software",
    cluster: "analysis",
    title: "Site analysis tool for architects",
    seoTitle: "Site analysis tool for architects: diagrams from open data",
    description: "Architectural site analysis software in the browser: figure-ground, building heights and uses, walking distance, noise, sun, shadow, wind and slope diagrams for any site, with legends and scale.",
    intro: "A site analysis board usually takes days of tracing maps. TOPOLUMA draws the standard diagrams of an architectural site analysis from open data around any site, anywhere in the world, and lays them out on a sheet you can print or edit.",
    points: [
      ["Diagrams from data", "Figure-ground, streets and green space, building heights in bands, building use and age, land use, walking distance in minutes, modelled road noise, shadows, elevation, slope and aspect."],
      ["Climate", "Sun path and shadows for any date, insolation sheets, and wind roses from five years of hourly data."],
      ["Figures", "Coverage, estimated floor area and floor area ratio, green share and street length inside the frame."],
      ["Ready for a board", "One diagram or a set on A4 to A1, as PDF, PNG, JPEG or SVG, each with a legend, north arrow and scale bar."],
    ],
    steps: ["Search the site and draw the area.", "Generate the preview.", "Open Analysis, choose a circle or square around the site and its size.", "Pick the diagrams and download the sheet."],
    limits: "Building heights, uses and ages come from OpenStreetMap and are only as complete as the map; each diagram states how many buildings have the value mapped. Noise is a model from road classes, not a measurement.",
    guide: "/help#analysis",
    related: ["sun-path-analysis-tool", "architectural-shadow-analysis", "gis-site-analysis-tool", "massing-feasibility-study-tool"],
  },
  {
    slug: "gis-site-analysis-tool",
    cluster: "analysis",
    title: "GIS site analysis tool for designers",
    description: "Site analysis with GIS data but without a GIS: OpenStreetMap layers, terrain, land cover and your own DXF, KML, GeoJSON or shapefiles, with coordinate systems handled for you.",
    intro: "TOPOLUMA gives architects and landscape designers the GIS layers they need around a site without setting up QGIS: open data, your own files and the coordinate systems in one place.",
    points: [
      ["Open data", "OpenStreetMap buildings, roads, railways, water and vegetation; ESA WorldCover tree cover; terrain from Mapterhorn (Copernicus GLO-30 and national models)."],
      ["Your files", "Import DXF, GeoJSON, KML, KMZ and shapefiles. Choose WGS 84, a UTM zone, an EPSG code or a proj4 string; the system is guessed from the file first."],
      ["Measurements", "Distance, path length, area and perimeter on the map; parcel sides, angles and the direction each side faces."],
      ["Back to GIS", "Export GeoJSON in WGS 84, or DXF and IFC in UTM, so the work goes back into QGIS or ArcGIS."],
    ],
    steps: ["Draw the area or import a file and set the area around it.", "Choose the layers and generate.", "Check the coordinate system of each imported file in Layers.", "Export the formats you need."],
    limits: "TOPOLUMA is not a full GIS: there is no attribute table editing, raster analysis or custom projections for output beyond local metres and UTM.",
    guide: "/help#layers",
    related: ["architectural-site-analysis-software", "terrain-analysis-software", "elevation-profile-tool", "dxf-site-plan-export"],
  },
  {
    slug: "terrain-analysis-software",
    cluster: "terrain",
    title: "Terrain analysis software for building sites",
    description: "Read the ground of a site: contours, elevation, slope and aspect maps, height difference across a plot and terrain sections, from global elevation data.",
    intro: "Before a survey arrives, TOPOLUMA shows how a site falls: contours, slope and aspect, the height difference across the plot, and sections through the ground.",
    points: [
      ["Contours", "Any interval from 0.25 m to 100 m, index contours and labels, with a suggested interval for the relief."],
      ["Slope and aspect", "Elevation, slope and aspect diagrams in the Analysis tab."],
      ["Across the plot", "Height difference and average slope of a parcel once the preview is generated."],
      ["Sections", "Ground profiles with vertical exaggeration, buildings cut on the line and trees behind."],
    ],
    steps: ["Draw the area.", "Set the contour interval and generate.", "Draw the parcel in the Parcel tab for its height difference and slope.", "Cut sections where the ground matters."],
    limits: "The elevation data is about 30 m in most of the world (Copernicus GLO-30), finer where an open national model exists. It shows the shape of the land, not retaining walls or small earthworks, and it is not a substitute for a survey.",
    related: ["elevation-profile-tool", "contour-line-generator", "3d-terrain-generator", "topographic-map-generator"],
    guide: "/data-sources",
  },
  {
    slug: "elevation-profile-tool",
    cluster: "terrain",
    title: "Elevation profile and terrain section tool",
    seoTitle: "Elevation profile tool: terrain sections to DXF, PDF and CSV",
    description: "Draw a line anywhere on Earth and get its elevation profile: read height and slope along it, then export a to-scale terrain section with the buildings and trees on and behind the line as DXF, PDF, SVG or CSV.",
    intro: "Draw a line across a site and TOPOLUMA builds its elevation profile from global and national elevation models: the ground, the buildings cut by the line, the buildings and trees behind it, water and the roads and rivers it crosses. Read it on screen, or take it into a drawing or a spreadsheet.",
    points: [
      ["Read it on screen", "Hover the profile to read the distance from the start, the elevation and the slope in per cent at any point."],
      ["A real site section", "Buildings on the line are drawn cut and buildings and trees behind it in elevation, up to 500 m deep, looking to the side you choose."],
      ["Honest exaggeration", "Vertical exaggeration from 1× to 10× for gentle ground, with the datum and the scale kept truthful."],
      ["Four exports", "DXF for CAD, vector PDF and SVG for boards, and a CSV with distance, elevation, coordinates and longitude and latitude for every sample."],
    ],
    steps: ["Search the place and draw the area, then generate the preview.", "Open Sections and click two points on the map for the line (up to 12 sections).", "Choose the viewing side, the depth behind the line and the exaggeration, and hover the profile to read it.", "Export the section as DXF, PDF, SVG or CSV, or save it to your files."],
    limits: "The profile follows the elevation model: about 30 m (Copernicus GLO-30) in most of the world, finer where an open national model exists, and a surface model in forests and cities in many places. It shows the shape of the land, not kerbs, walls or small earthworks, and it is not a survey.",
    guide: "/help#sections",
    related: ["terrain-analysis-software", "contour-line-generator", "architectural-site-analysis-software", "cad-terrain-export"],
  },
  {
    slug: "topographic-map-generator",
    cluster: "contours",
    title: "Topographic map generator",
    description: "Generate a topographic map of any area with contours, buildings, roads and water, and download it as a true-scale PDF or SVG, or as DXF for CAD.",
    intro: "Draw a rectangle anywhere and TOPOLUMA makes a topographic map of it: contours with index lines and labels, buildings, roads, railways, water and vegetation, at the scale you choose.",
    points: [
      ["True scale", "PDF and SVG at 1:50 to 1:200,000 on A4 to A0, with a title block, north arrow and scale bar."],
      ["Contours your way", "Interval, index lines, labels and smoothing."],
      ["Layers", "Buildings, roads by class, paths, railways, waterways, water bodies, vegetation and trees."],
      ["CAD and GIS too", "The same map as DXF on named layers in metres, or as GeoJSON."],
    ],
    steps: ["Search the place and draw the area (up to 150 km²).", "Choose the layers and contour interval.", "In Export, choose the paper and scale; the panel says whether it fits.", "Download PDF, SVG or DXF."],
    limits: "Map content comes from OpenStreetMap and global elevation models; check it against official maps where accuracy matters.",
    guide: "/help#export",
    related: ["contour-line-generator", "dxf-site-plan-export", "3d-terrain-generator", "terrain-analysis-software"],
  },
  {
    slug: "contour-line-generator",
    cluster: "contours",
    title: "Contour line generator",
    seoTitle: "Contour line generator online: contours to DXF, PDF and SVG",
    description: "Generate contour lines for any area on Earth from global and national elevation models, with index lines and labels, and download them as DXF at their elevations, PDF, SVG or GeoJSON.",
    intro: "Draw an area and TOPOLUMA traces contour lines from the terrain model in your browser. Choose the interval, index lines, smoothing and labels, check the result on the map or in 3D, then take the lines into CAD or GIS.",
    points: [
      ["Your interval", "From 0.25 m to 100 m, with an interval suggested from the relief of the area. Index lines every 2nd, 4th, 5th or 10th line."],
      ["Readable lines", "Smoothing in steps from off to strong, and elevation labels along the index lines."],
      ["At their height in CAD", "In DXF each contour is a polyline at its elevation on CONTOUR_MINOR or CONTOUR_INDEX, labels on CONTOUR_LABELS, so Civil 3D or Revit can build a surface from them."],
      ["Paper and GIS", "True-scale PDF and SVG with a title block, north arrow and scale bar, or GeoJSON in WGS 84 with the elevation on every line."],
    ],
    steps: ["Search the place and draw the area (up to 150 km²).", "In Layers, set the interval, index lines, smoothing and labels.", "Generate the preview and check the lines on the map or in 3D.", "In Export, choose DXF, PDF, SVG or GeoJSON and the coordinates, and download."],
    limits: "Contours are traced from the elevation model: about 30 m (Copernicus GLO-30) in most of the world, finer where an open national model exists. A fine interval over a coarse model looks precise but is interpolated, so it will not show terraces, retaining walls or small earthworks. It is a design base, not a survey.",
    guide: "/guides/export-contour-lines-to-dxf",
    related: ["topographic-map-generator", "dxf-site-plan-export", "terrain-analysis-software", "cad-terrain-export"],
  },
  {
    slug: "3d-terrain-generator",
    cluster: "terrain",
    title: "3D terrain generator",
    description: "Turn any place on Earth into 3D terrain from real elevation data: explore it in the browser with buildings or imagery, then export OBJ, STL for 3D printing, DXF 3D or IFC.",
    intro: "TOPOLUMA builds 3D terrain from global and national elevation models. Look at the site in 3D in the browser, set the mesh and the vertical exaggeration, and download a model for CAD, BIM, rendering or a 3D printer.",
    points: [
      ["3D in the browser", "The terrain in 3D with OpenStreetMap buildings, roads and water, or with satellite imagery draped over it, at true scale by default."],
      ["A mesh you control", "Mesh resolution from 2 m to 50 m and vertical exaggeration from 1× to 5× for the exported terrain."],
      ["Ready to print", "A watertight STL with a solid base of the thickness you set, scaled to the print width you choose."],
      ["Ready for CAD and BIM", "OBJ with named objects (Z-up or Y-up), DXF 3D faces, and IFC 4 with triangulated terrain and a map conversion to UTM."],
    ],
    steps: ["Search the place and draw the area.", "Turn on 3D view to read the terrain, and keep the 3D terrain surface on in Layers.", "Set the mesh resolution, the exaggeration and, for STL, the base thickness and print width.", "Export OBJ, STL, DXF 3D or IFC."],
    limits: "The model follows the elevation data, so it is smoothed at the resolution of the source (about 30 m in most places). A 2 m mesh over 30 m data gives a smoother surface, not more detail. Buildings are extruded footprints with mapped or default heights.",
    guide: "/help#export",
    related: ["3d-terrain-model-export", "terrain-analysis-software", "contour-line-generator", "cad-terrain-export"],
  },
  {
    slug: "cad-site-plan-generator",
    cluster: "design",
    title: "CAD site plan generator",
    description: "Draw a site plan to scale over the real surroundings with CAD-style tools, then download a vector PDF or SVG sheet or a presentation image.",
    intro: "TOPOLUMA puts the generated site under a drawing board in metres. Draw the proposal with CAD precision over the real buildings, roads, contours and trees, add buildings, trees, parking and dimensions, and download a sheet at a true scale or a DXF for CAD.",
    points: [
      ["CAD precision", "Typed lengths and angles, relative points, 15° steps, snapping to corners, midpoints, edges and intersections of the site and your files, rotate around a base point."],
      ["Site elements", "Buildings with height and roof, trees and rows of trees, parking rows with bay angles and accessible bays, roads and paths with a width, site furniture, ground finishes and dimensions."],
      ["Your drawings", "Copy an imported DXF, KML, GeoJSON or shapefile into editable layers, or place a plan without coordinates with the Calibrate and Align tools."],
      ["Sheets and CAD", "Vector PDF and SVG with selectable text, a presentation image with textures and shadows at up to 600 dpi, or DXF in real-world metres with one CAD layer per plan layer."],
    ],
    steps: ["Generate the site preview.", "Open the Plan tab and draw on the layers.", "Switch to Presentation for a rendered look.", "Choose paper, scale and format (PDF, SVG, PNG, JPEG or DXF) and download."],
    limits: "There is no parallel offset command yet, and the DXF of the plan carries lines, outlines and text but no sheet, fills or pictures. The surroundings are as complete as OpenStreetMap at the site.",
    guide: "/help#plan",
    related: ["massing-feasibility-study-tool", "dxf-site-plan-export", "architectural-site-analysis-software", "architectural-shadow-analysis"],
  },
  {
    slug: "massing-feasibility-study-tool",
    cluster: "design",
    title: "Massing and site feasibility study tool",
    seoTitle: "Massing study and site feasibility tool with FAR and coverage",
    description: "Test how much fits on a site: draw or generate building volumes on the real terrain, see gross floor area, FAR, coverage, dwellings and parking update, check them against your planning rules and compare scenarios.",
    intro: "A feasibility study asks how much can be built on a plot, how tall it gets and whether it meets the rules. TOPOLUMA answers it on the real site: draw volumes or generate a typology, and the floor area, floor area ratio, coverage, dwellings and parking update as you work, checked against the rules you enter.",
    points: [
      ["Volumes on the real site", "Draw buildings with the plan editor's CAD tools or generate one of eight typologies, then set floors, floor-to-floor height, use and roof, stack volumes and push or pull them in 3D."],
      ["Figures as you draw", "Gross and net floor area, footprint, volume, FAR, coverage, open space, dwellings, density, parking required and provided, and heights, labelled as estimates with the formulas shown."],
      ["Planning rules", "Height, storeys, FAR, coverage, green area, setbacks, separation, footprint, density, parking and zones you draw, with failing volumes coloured in 3D."],
      ["Scenarios and outputs", "Up to 12 scenarios compared side by side, a 3D presentation render, an XLSX workbook, a PDF report, a Rhino .3dm, and a read-only 3D link to share."],
    ],
    steps: ["Search the site, draw the area and generate the preview.", "Draw the parcel and enter the planning rules from your zoning plan or permit.", "Open Massing: draw volumes or pick a typology, and adjust floors, heights and uses.", "Compare scenarios, then export the report, the workbook or the 3D model."],
    limits: "Every figure is an estimate from the volumes and the assumptions you set, and the planning rules are the values you enter: TOPOLUMA does not know local regulations. A read-only share link needs an account and a saved project.",
    guide: "/help#massing",
    related: ["cad-site-plan-generator", "architectural-site-analysis-software", "architectural-shadow-analysis", "3d-terrain-model-export"],
  },
  {
    slug: "sun-path-analysis-tool",
    cluster: "analysis",
    title: "Sun path analysis tool",
    description: "See the sun path over a site for any date, with sunrise, sunset and the sun's position in the site's own time zone, and download an insolation sheet.",
    intro: "TOPOLUMA draws the day's sun path over a 3D model of the site and its surroundings, in the site's own time zone, for any date.",
    points: [
      ["Any date and time", "Solstices and equinoxes are one click away; a slider moves from sunrise to sunset."],
      ["Real surroundings", "Terrain, OpenStreetMap buildings, generated trees and bridges cast shadows."],
      ["Accurate positions", "NOAA solar equations; times are worked out for the site's location."],
      ["Insolation sheet", "One panel per date with the model, the compass ring and the sun path, as PDF, PNG, JPEG or SVG on A4 to A1."],
    ],
    steps: ["Generate the preview.", "Open Sun and pick a date.", "Move through the day and orbit the model.", "Download the insolation sheet."],
    limits: "Building heights come from OpenStreetMap (or a default height when none is mapped), so shadows of individual buildings may differ from reality.",
    guide: "/help#sun",
    related: ["architectural-shadow-analysis", "architectural-site-analysis-software", "massing-feasibility-study-tool", "terrain-analysis-software"],
  },
  {
    slug: "architectural-shadow-analysis",
    cluster: "analysis",
    title: "Architectural shadow analysis",
    description: "Study the shadows on and around a site through the day and the year, in 3D and as plan diagrams with the shadow 3 hours either side.",
    intro: "Check what shades a site and when: the surrounding buildings, trees and the terrain itself, in 3D or as a plan diagram for a board.",
    points: [
      ["3D shadows", "Terrain, buildings, trees and bridges lit by the real sun at any date and time."],
      ["Plan diagram", "Shadows on level ground at a chosen time, with lighter shadows 3 hours either side."],
      ["Sun hours", "Hours of direct sun on the ground for a day or averaged over the year, with shadows from terrain, buildings and trees, and the share of open ground over your threshold."],
      ["Your proposal", "Buildings drawn in the site plan editor cast shadows in the presentation view from a chosen sun."],
      ["Sheets", "Insolation sheets and analysis diagrams ready to print."],
    ],
    steps: ["Generate the preview.", "Use Sun for 3D shadows, or Analysis for the shadow diagram.", "Choose the dates that matter (often the winter solstice).", "Download the sheet."],
    limits: "The shadow diagram assumes level ground for shadow lengths; the sun hours diagram and the 3D view include terrain. Sun hours are clear-sky figures (no cloud). Building heights are as mapped in OpenStreetMap.",
    guide: "/help#sun",
    related: ["sun-path-analysis-tool", "architectural-site-analysis-software", "massing-feasibility-study-tool", "cad-site-plan-generator"],
  },
  {
    slug: "dxf-site-plan-export",
    cluster: "export",
    title: "DXF site plan export",
    description: "Download the surroundings of any site as a DXF in metres with named layers: contours at their elevations, buildings, roads, water and trees, in local or UTM coordinates.",
    intro: "Get a clean DXF of a site to start drawing in AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks or Rhino, in metres and on layers you can switch off.",
    points: [
      ["Named layers", "CONTOUR_MINOR, CONTOUR_INDEX, BUILDINGS, ROADS_MAJOR and more, with closed polylines for buildings and water."],
      ["Real elevations", "Contours sit at their height, so Civil 3D and Revit can build a surface from them."],
      ["Coordinates", "Local metres from the south-west corner or the centre, or UTM, stated in the README in the download."],
      ["Also 3D", "DXF 3D faces of terrain and buildings, and IFC 4 for BIM."],
    ],
    steps: ["Draw the area and generate.", "In Export, choose DXF 2D (and 3D if needed) and the coordinates.", "Download; several formats come as one ZIP with a README.", "In CAD, insert in metres, origin to origin."],
    limits: "DXF R12 is used for compatibility; there are no hatches or dimension entities, and text uses the standard font of your CAD program.",
    guide: "/help#cad",
    related: ["cad-terrain-export", "contour-line-generator", "topographic-map-generator", "cad-site-plan-generator"],
  },
  {
    slug: "cad-terrain-export",
    cluster: "export",
    title: "CAD terrain export",
    description: "Get the terrain of a site into AutoCAD, Civil 3D, Revit, ArchiCAD, Rhino or SketchUp: contours at their elevations, a 3D terrain mesh or an IFC site, in local metres or UTM.",
    intro: "Each CAD and BIM program prefers terrain in a different form. TOPOLUMA exports the same site as contour lines at their heights, as a triangulated surface or as an IFC site, so you can use whichever your software builds on best.",
    points: [
      ["AutoCAD and Civil 3D", "DXF 2D with contours as polylines at their elevation to build a surface, or DXF 3D faces for the terrain mesh."],
      ["Revit and ArchiCAD", "IFC 4 with the terrain, buildings and a map conversion to UTM, or DXF contours to build a toposurface or mesh."],
      ["Rhino, SketchUp and Blender", "OBJ in metres with terrain, buildings and trees as separate objects, Z-up or Y-up."],
      ["Coordinates that line up", "Local metres from the south-west corner or the centre, or UTM (WGS 84), written down in the README in every download."],
    ],
    steps: ["Draw the area and generate the preview.", "In Export, pick the format for your program and the coordinates.", "Download; several formats come as one ZIP with a README.", "In your program, insert in metres: origin to origin for local coordinates, or at the UTM position."],
    limits: "DXF is written as R12 for compatibility, without hatches or dimension objects. Terrain detail follows the elevation source (about 30 m in most places). Read the workflow for your program in the guide before relying on the terrain for design levels.",
    guide: "/guides/terrain-ifc-revit-archicad",
    related: ["dxf-site-plan-export", "3d-terrain-model-export", "contour-line-generator", "3d-terrain-generator"],
  },
  {
    slug: "3d-terrain-model-export",
    cluster: "export",
    title: "3D terrain model export",
    description: "Export a 3D model of a site's terrain and buildings as OBJ, watertight STL for 3D printing, DXF 3D or georeferenced IFC 4.",
    intro: "TOPOLUMA builds a 3D model of the ground and the buildings on it, ready for Rhino, SketchUp, Blender, a BIM model or a 3D printer.",
    points: [
      ["OBJ", "Terrain, buildings and trees as named objects, Z-up or Y-up, in metres."],
      ["STL for printing", "A watertight solid with a base, scaled to the print width you choose, with vertical exaggeration."],
      ["IFC 4", "IfcSite with triangulated terrain and extruded buildings, with a map conversion to UTM."],
      ["DXF 3D", "3D faces for CAD programs."],
    ],
    steps: ["Draw the area and generate.", "In Export, choose OBJ, STL, IFC or DXF 3D.", "For STL, set the print width.", "Download and open in your 3D software or slicer."],
    limits: "The terrain follows global elevation data (about 30 m in most places), so small features of the ground are smoothed; buildings are extruded footprints with mapped or default heights.",
    guide: "/help#export",
    related: ["3d-terrain-generator", "cad-terrain-export", "terrain-analysis-software", "dxf-site-plan-export"],
  },
];

export const SOLUTIONS: Solution[] = BASE.map((s) => ({ ...s, ...DETAILS[s.slug] }));

export const solutionBySlug = (slug: string) => SOLUTIONS.find((s) => s.slug === slug);
